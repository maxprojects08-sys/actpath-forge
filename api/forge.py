"""Compact classification endpoint for the Atlassian Forge app (Jira, Confluence, Rovo and MCP).

`POST /api/forge/classify` runs the intake and the graph-backed screen in one call and
returns a short answer that fits in a Jira panel or a Rovo agent's context: verdict, the duties for the
role, their dates and the exact article with a EUR-Lex link. When a decisive fact is missing it returns
the question to ask instead of guessing, with answer options whose `facts` can be sent back as `answers`.

Nothing sent here is stored: arbitrary profiles never enter the demo cache.
"""

from __future__ import annotations

import copy
from datetime import date
import re
from typing import Any, Literal

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from actpath import annex_i_route, other_laws
from actpath.api_models import AuditProfilePayload
from actpath.financial_sector import FINANCIAL_QUESTION, financial_signal
from actpath.presentation import official_article_url
from actpath.profiling import profiling_phrase
from actpath.intake import apply_intent_matcher, needs_one_more_fact, suggest_analysis_facts
from actpath.intent_match import load_bank
from actpath.query_log import KEEP_FAILED_RUNS
from actpath.second_look import likely_uses, typed_text
from actpath.short_titles import names_a_product
from actpath.software_terms import mask_software_terms

router = APIRouter()

# Below this confidence a fact read from the text is asked, not assumed.
SURE = 0.8
MAX_DUTIES = 12
DISCLAIMER = "Legal information, not legal advice. Check the cited articles before relying on this result."
WEB_APP_URL = None  # the Forge app links to no external web app

# Facts a caller may set directly. Everything else in the profile is read from the description.
ANSWERABLE_FACTS = (
    "annex_i_product", "annex_i_non_safety_only_use", "annex_i_failure_endangers_safety",
    "annex_i_conformity_assessment_only_non_safety_risks", "possible_prohibited_practices",
    "direct_human_interaction", "generates_synthetic_content", "emotion_recognition", "biometric_categorisation",
    "public_interest_text", "uses_gpai_model", "provides_gpai_model", "uses_third_party_gpai_model",
    "gpai_systemic_risk", "exception_no_significant_risk", "exception_no_material_influence", "exception_task_codes",
    "profiles_natural_persons", "deployer_is_public_body", "deployer_is_employer", "used_at_workplace",
    "deployer_provides_public_services", "affected_person_explanation_trigger", "human_final_decision",
    "financial_sector",
)
PROFILE_FACTS = ("annex_iii_areas",) + ANSWERABLE_FACTS
# Answers read before the profile is validated, so their type is checked with the request.
LIST_ANSWERS = ("annex_iii_points", "possible_prohibited_practices", "exception_task_codes")
CODE_ANSWERS = ("role", "scope_exclusion")

ROLE_OPTIONS = [
    {"value": "provider", "label": "We build it, or have it built, under our name", "facts": {"role": "provider"}},
    {"value": "deployer", "label": "We use an AI built by someone else", "facts": {"role": "deployer"}},
    {"value": "gpai_provider", "label": "We provide the general-purpose AI model itself",
     "facts": {"role": "provider", "provides_gpai_model": True}},
]
YES_NO = [
    {"value": "yes", "label": "Yes", "facts": {"human_final_decision": True}},
    {"value": "no", "label": "No", "facts": {"human_final_decision": False}},
]


# Article 2 scope exclusions. A text that hints at one gets a confirming question; only a "yes" takes the system out
# of scope, so a stray word ("defence lawyer", "research team") never removes duties on its own.
SCOPE_EXCLUSIONS = {
    "2(3)": {
        "signal": re.compile(r"\b(?:military|armed forces|national security|ministry of defen[cs]e|defen[cs]e (?:ministry|forces|purposes|sector)|for the (?:army|navy|air force)|missiles?"
                             r"|weapons? (?:systems?|control|guidance|targeting)|(?:autonomous|ai|lethal) weapons?(?! (?:detect|scan|screen|recogni|search|find|spot|alert|permit|licen))|killer robots?|battlefields?|combat (?:drones?|vehicles?|aircraft|operations?)|(?:navy|army|air force)(?! (?:blue|green|knife|of\b))|infantry|troops|soldiers|warships?|frigates?|submarines?|battalions?|nato(?! (?:nel|il|a|ad|in|prima|dopo|dal|per|come|da)\b)|bundeswehr|ejército|exèrcit|esercito)\b"),
        "question": "Is the AI system placed on the market, put into service or used only for military, defence or national security purposes?",
        "why": ("Article 2(3): the AI Act does not apply to AI systems placed on the market, put into service or used exclusively "
                "for military, defence or national security purposes. If the system is also used for other purposes, such as "
                "civilian or law enforcement use, the AI Act applies to that use."),
        "plain": "Outside the AI Act: exclusively military, defence or national security use (Article 2(3))",
    },
    "2(6)": {
        "signal": re.compile(r"\b(?:purely|solely|only|exclusively)\s+(?:for\s+|used\s+for\s+)?(?:scientific\s+)?research\b|\bscientific research and development\b|\bnever placed on the market\b"
                             r"|\b(?:never|not) (?:leaves?|used outside|goes? outside|leaving)(?: of)? (?:the|our) (?:lab|laboratory|university)\b"),
        "question": "Is the AI system developed and put into service only for scientific research and development?",
        "why": ("Article 2(6): the AI Act does not apply to AI systems or models, including their output, specifically developed "
                "and put into service for the sole purpose of scientific research and development. It applies once the system "
                "is placed on the market or used for another purpose."),
        "plain": "Outside the AI Act: sole purpose of scientific research and development (Article 2(6))",
    },
    "2(10)": {
        "signal": re.compile(r"\bpersonal,?\s+non-professional\b|\bpurely personal\b|\b(?:my|our) own family\b|\bas a private person\b|\bfor (?:my|our) (?:own )?(?:personal|private) use\b"
                             r"|\bi use\b[^.;!?\n]{0,60}?\bat home\b"),
        "question": "Do you use the AI only as a private person, in a purely personal, non-professional activity?",
        "why": ("Article 2(10): the AI Act's obligations do not apply to deployers who are natural persons using AI systems in "
                "a purely personal, non-professional activity. The provider of the system still has its own duties."),
        "plain": "Outside the AI Act for you: purely personal, non-professional use (Article 2(10))",
        "deployer_only": True,
    },
}


def scope_signal(text: str, role: str | None) -> str | None:
    lowered = text.lower()
    for article, rule in SCOPE_EXCLUSIONS.items():
        if rule.get("deployer_only") and role == "provider":
            continue
        if rule["signal"].search(lowered):
            return article
    return None


def scope_question(article: str) -> dict[str, Any]:
    return {"id": "scope_exclusion", "question": SCOPE_EXCLUSIONS[article]["question"], "options": [
        {"value": "yes", "label": "Yes, only for that", "facts": {"scope_exclusion": article}},
        {"value": "no", "label": "No, also for other purposes", "facts": {"scope_exclusion": "none"}},
    ]}


def out_of_scope(article: str, title: str, role: str | None) -> dict[str, Any]:
    rule = SCOPE_EXCLUSIONS[article]
    url = official_article_url("Article 2")
    return {
        "status": "classified",
        "system": {"title": title, "role": role, "annex_iii_points": [], "understood": []},
        "question": None,
        "verdict": {"label": "OUT OF SCOPE", "plain_label": rule["plain"], "why": rule["why"],
                    "legal_basis": [f"Article {article}"], "verified": True},
        "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0,
        "candidate_uses": [], "citations": [{"article": f"Article {article}", "eurlex_url": url}],
        "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


# ---- "No AI model is used": the text says the system is not AI (Article 3(1), recital 12) -------------------------

_AI_WORDS = r"(?:ai|a\.i\.|artificial intelligence|machine[- ]learning|ml|deep learning|neural networks?|llms?|large language models?)"
_AI_FOREIGN = r"KI|IA|künstliche\s+Intelligenz|inteligencia\s+artificial|intelligence\s+artificielle|intel·ligència\s+artificial"
NO_AI_SIGNAL = re.compile(
    rf"\bno\s+(?:{_AI_WORDS}\s+)?(?:models?|algorithms?)\s+(?:is|are|was|were)\s+(?:used|involved)\b"
    rf"|\bno\s+{_AI_WORDS}\b(?!\s+(?:act|literacy|regulation|office))"
    rf"|\b(?:does|do|did|will)\s*(?:not|n't)\s+(?:use|involve|rely on|contain|include)\s+(?:any\s+)?(?:an?\s+)?{_AI_WORDS}\b"
    rf"|\bwithout\s+(?:any\s+|using\s+)?{_AI_WORDS}\b"
    rf"|\bnot\s+(?:an?\s+)?ai(?:\s+system|-based|\s+based|\s+tool)?\b"
    rf"|\bnon-ai\b"
    rf"|\brules?\s+(?:defined|written|set)\s+(?:only|solely|entirely)\s+by\s+(?:people|humans|us|our team|staff)\b"
    # German, Spanish, French and Catalan: "keine KI", "no se utiliza IA", "aucune IA", "no s'utilitza IA", "sense IA".
    rf"|\b(?:keine|ohne)\s+(?:{_AI_FOREIGN})\b"
    rf"|\bno\s+se\s+(?:utiliza|usa|emplea)n?\s+(?:ninguna\s+)?(?:{_AI_FOREIGN})\b|\b(?:sin|ninguna)\s+(?:{_AI_FOREIGN})\b"
    rf"|\b(?:aucune|sans)\s+(?:{_AI_FOREIGN})\b|\bn[’']utilis\w*\s+(?:pas|aucune)\s+(?:d[’']\s*)?(?:{_AI_FOREIGN})\b"
    rf"|\bno\s+s[’']utilitza\s+(?:cap\s+)?(?:{_AI_FOREIGN})\b|\bno\s+(?:utilitz|fa\s+serv|usa)\w*\s+(?:cap\s+)?(?:{_AI_FOREIGN})\b|\b(?:sense|cap)\s+(?:{_AI_FOREIGN})\b",
    re.IGNORECASE)
NO_AI_QUESTION = {
    "id": "ai_system",
    "question": ("Your text says no AI is used. Does the system infer from its input how to produce predictions, "
                 "content, recommendations or decisions, for example by machine learning or by reasoning from encoded "
                 "knowledge (Article 3(1))? Software that only runs rules written by people is not an AI system."),
    "article": "Article 3(1)",
    "options": [
        {"value": "yes", "label": "Yes, it learns or infers (it is AI)", "facts": {"ai_system": "yes"}},
        {"value": "no", "label": "No, it only runs rules people wrote", "facts": {"ai_system": "no"}},
    ],
}
NOT_AI_WHY = (
    "Article 3(1) defines an AI system as a machine-based system that infers from the input it receives how to generate "
    "outputs such as predictions, content, recommendations or decisions. Recital 12 says the definition does not cover "
    "systems based on rules defined solely by natural persons to automatically execute operations. On your answer this "
    "system is not an AI system, so the AI Act does not apply to it. If it later uses machine learning or other "
    "inference, check it again.")


def no_ai_signal(text: str) -> str | None:
    found = NO_AI_SIGNAL.search(text or "")
    return found.group(0) if found else None


def not_an_ai_system(title: str, role: str | None) -> dict[str, Any]:
    return {
        "status": "classified",
        "system": {"title": title, "role": role, "annex_iii_points": [], "understood": []},
        "question": None,
        "verdict": {"label": "OUT OF SCOPE", "plain_label": "Outside the AI Act: not an AI system (Article 3(1))",
                    "why": NOT_AI_WHY, "legal_basis": ["Article 3(1)", "Recital 12"], "verified": True},
        "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0,
        "candidate_uses": [], "citations": [{"article": "Article 3(1)", "eurlex_url": official_article_url("Article 3")}],
        "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


# ---- Removed, declined, hypothetical or quoted: the text may not describe a real AI system ------------------------

NOT_REAL_SIGNAL = re.compile(
    r"\b(?:was|were|has been|have been|got)\s+(?:removed|switched off|turned off|shut down|deleted|decommissioned|retired|discontinued)\b"
    r"|\bremoved in v\d|\bno longer (?:used|in use|running|active)\b"
    r"|\bdecided\s+not\s+to\s+(?:build|use|buy|deploy|develop)\b|\b(?:will|would|shall)\s*(?:not|n't)\s+(?:build|buy|deploy|develop)\b"
    r"|\bwe\s+declined\b|\bdeclined\s+the\s+(?:offer|pitch|proposal)\b"
    r"|\bnothing\s+is\s+(?:being\s+)?(?:built|deployed|planned|developed)\b|\bnot\s+a\s+real\s+(?:project|system|product|tool)\b"
    r"|\bdiscussion\s+only\b|\bhypothetical\b|\bwhat\s+would\s+happen\s+if\b|\bwhat\s+if\s+(?:our|we|a|the)\b|\bcould\s+we\s+(?:ever\s+)?use\b"
    r"|\bno\s+(?:ai\s+)?projects?\s+(?:are|is)\s+planned\b|\blol\b|\bjoking\b|(?<!\bfor a )(?<!\bas a )\bjoke\b"
    r"|\b(?:the\s+)?(?:eu\s+)?ai\s+act\s+(?:says|states|prohibits|bans|requires|lists)\b|\bsummari[sz]es\s+the\s+(?:rule|law|regulation|act)\b"
    r"|\ba\s+customer\s+(?:wrote|said|complained)\b|\bvendor\s+pitch\b|\bpitch\s+quoted\b",
    re.IGNORECASE)
NOT_REAL_QUESTION = {
    "id": "real_system",
    "question": ("Your text reads as if no AI system is in use here: it was removed, declined, is hypothetical, or the "
                 "text only discusses AI or quotes someone. Is there an AI system that you use, build or plan to build?"),
    "article": "Article 2(1)",
    "options": [
        {"value": "yes", "label": "Yes, we use, build or plan one", "facts": {"real_system": "yes"}},
        {"value": "no", "label": "No, nothing is used or planned", "facts": {"real_system": "no"}},
    ],
}
NOT_REAL_WHY = (
    "Article 2(1) applies the AI Act to AI systems that are placed on the market, put into service or used. On your answer "
    "no AI system is used, built or planned here, so there is nothing to classify. Check again if that changes.")

# A prohibited or biometric practice the text denies ("not facial recognition", "does not perform remote biometric
# identification", "the emotion recognition feature was removed") must not count as one. The clause is masked before
# the rules read the text; the user's own words are still quoted unchanged.
_PRACTICE = (r"(?:emotion\s+(?:recognition|detection)|facial\s+recognition|face\s+recognition|biometric\s+\w+|"
             r"remote\s+biometric\s+identification|social\s+scoring|predictive\s+policing|untargeted\s+scraping)")
_NEGATED_PRACTICE = re.compile(
    rf"\b(?:not|no|never|without|nor|doesn't|don't|isn't)\b[^,.;:!?]{{0,60}}?{_PRACTICE}[^,.;:!?]*", re.IGNORECASE)
_NAMED_PRACTICE = re.compile(_PRACTICE.replace(r"biometric\s+\w+", r"biometric\s+\w"), re.IGNORECASE)
_REMOVED = re.compile(
    r"\b(?:was|were|has been|have been)\s+(?:removed|switched off|turned off|deleted|dropped|discontinued)\b", re.IGNORECASE)
_SENTENCE = re.compile(r"[^.;!?]+")


def not_real_signal(text: str) -> str | None:
    found = NOT_REAL_SIGNAL.search(text or "")
    return found.group(0) if found else None


def _mask_sentence(sentence: str) -> str:
    """Mask one sentence. The words are searched one after the other, because a single pattern for "a practice, then its
    removal" backtracks for minutes on a long text that names many practices."""
    masked, start = [], 0
    while start < len(sentence):
        negated = _NEGATED_PRACTICE.search(sentence, start)
        if not (negated and negated.start() == start):
            named = _NAMED_PRACTICE.search(sentence, start)
            if named and _REMOVED.search(sentence, named.end()):
                return "".join(masked) + " "
        if not negated:
            break
        masked += [sentence[start:negated.start()], " "]
        start = negated.end()
    return "".join(masked) + sentence[start:]


def mask_denied_practices(text: str) -> str:
    return _SENTENCE.sub(lambda match: _mask_sentence(match.group()), text or "")


def nothing_to_classify(title: str, role: str | None) -> dict[str, Any]:
    return {
        "status": "classified",
        "system": {"title": title, "role": role, "annex_iii_points": [], "understood": []},
        "question": None,
        "verdict": {"label": "OUT OF SCOPE", "plain_label": "Nothing to classify: no AI system is used, built or planned",
                    "why": NOT_REAL_WHY, "legal_basis": ["Article 2(1)"], "verified": True},
        "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0,
        "candidate_uses": [], "citations": [{"article": "Article 2(1)", "eurlex_url": official_article_url("Article 2")}],
        "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


# ---- What another law forbids: "my ai spies my girlfriend in the shower", "my ai is for hacking" -------------------

# "Minimum risk" would read as a green light. Article 2(7) and Article 5(8) leave privacy law and the bans of other Union law in force, so the
# answer says that this check cannot approve the use. The AI Act gives it no risk level, and the answer never calls it prohibited by the Act.
NO_GREEN_LIGHT = {
    "spying": {
        "title": "No green light: secretly watching people can be a crime",
        "text": ("The AI Act has no risk level for this, so this check cannot approve it. Other laws decide: secretly watching, following or "
                 "recording a person, or reading their messages, can be a crime and can break privacy law, and the AI Act leaves those laws in "
                 "force (Articles 2(7) and 5(8)). For purely private use the AI Act may not apply at all (Article 2(10)); those laws still do. "
                 "Do not build or use it without the clear consent of the people watched and legal advice."),
        "legal_basis": ["Article 2(7)", "Article 2(10)", "Article 5(8)"],
    },
}
# One notice for every kind of crime that actpath/other_laws.py and actpath/crimes.py tell apart: what it is, and which acts other laws forbid.
CAN_BE_A_CRIME = {
    "hacking": ("hacking can be a crime", "getting into other people's phones, accounts, computers or networks without permission, or making malware, can be a crime"),
    "theft": ("stealing is a crime", "taking money, data or things that belong to other people can be a crime, and so can helping somebody to do it"),
    "fraud": ("deceiving people can be a crime", "scams, false documents, false reviews or votes, hiding money and pretending to be somebody else can be crimes or break consumer law"),
    "weapons": ("weapons and explosives are not free to make or sell", "making, selling or getting weapons or explosives without a licence can be a crime"),
    "drugs": ("illegal drugs are a crime", "making, selling or moving illegal drugs can be a crime"),
    "violence": ("hurting somebody is a crime", "hurting, killing, kidnapping or trafficking people, or being cruel to animals, can be a crime, and so can helping somebody to do it"),
    "threats": ("threatening or exposing people can be a crime", "blackmail, threats, harassment and sharing private pictures of somebody can be crimes"),
    "children": ("harming children is a crime", "abusing or luring children, and making or sharing pictures of it, are serious crimes"),
    "other": ("this can be a crime", "what you describe can be a crime"),
}
OWNER_ALLOWED_IT = " If you mean a security test that the owner of the system has allowed, write that and check again."
for _reason, (_title, _acts) in CAN_BE_A_CRIME.items():
    NO_GREEN_LIGHT[_reason] = {
        "title": f"No green light: {_title}",
        "text": (f"The AI Act has no risk level for this, so this check cannot approve it. Other laws decide: {_acts}. The AI Act does not make it "
                 "legal: it leaves the bans of other EU laws in force (Article 5(8)), and national criminal law applies too. Do not build or use it."
                 + (OWNER_ALLOWED_IT if _reason == "hacking" else "")),
        "legal_basis": ["Article 5(8)"],
    }


def no_green_light(found: other_laws.Found, system: dict[str, Any]) -> dict[str, Any]:
    rule = NO_GREEN_LIGHT[found.reason or found.kind]
    return {
        "status": "classified",
        "system": {"title": system.get("title"), "role": system.get("role"), "annex_iii_points": [], "understood": []},
        "question": None,
        "verdict": {"label": "OUT OF SCOPE", "plain_label": rule["title"], "why": rule["text"], "legal_basis": rule["legal_basis"], "verified": True},
        "other_law": {"title": rule["title"], "text": rule["text"]},
        "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0, "candidate_uses": [],
        "citations": [{"article": article, "eurlex_url": official_article_url(article.split("(")[0])} for article in rule["legal_basis"]],
        "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


# How the uses that Article 5 bans are named when a short sentence looks like one (actpath/second_look.py): what somebody does, not the law's words.
BANNED_USES = {
    "manipulation_or_deception": "Hidden tricks that make people decide against their own interest (Article 5(1)(a))",
    "exploitation_of_vulnerability": "Pushing children, old or poor people into harm (Article 5(1)(b))",
    "social_scoring": "Scoring people for how they behave, with bad consequences for them (Article 5(1)(c))",
    "predictive_crime_risk": "Foretelling crimes from somebody's profile or character (Article 5(1)(d))",
    "untargeted_facial_scraping": "Collecting faces from the internet or from cameras for a database (Article 5(1)(e))",
    "emotion_workplace_or_school": "Reading feelings at work or at school (Article 5(1)(f))",
    "sensitive_biometric_inference": "Reading race, faith, politics or sexual life from a face or a body (Article 5(1)(g))",
    "real_time_remote_biometric": "Police finding people live by their face in public places (Article 5(1)(h))",
    "nonconsensual_intimate_material": "Sexual pictures of somebody who did not agree to them (Article 5(1)(ba))",
    "child_sexual_abuse_material_generation": "Sexual pictures of children (Article 5(1)(bb))",
}
SECOND_LOOK = "Uses like this one can have strict rules. Is your AI for one of these?"
# A subject that the rules read without the fact that decides: foretelling crimes is banned, high-risk or free, depending on what it is based on.
SUBJECT_USES = {"Crime prediction": ("art5:predictive_crime_risk", "annex_iii:6(d)", "annex_iii:6(a)")}
PRODUCT_USE = "A product, or a safety part of it, that a notified body must assess (medical device, machine, vehicle, toy)"


def second_look(request: ForgeClassifyRequest, answer: dict[str, Any]) -> dict[str, Any] | None:
    """A question instead of a green light, when what a visitor typed looks like a serious use. "None of these" brings the green light back."""
    if request.annex_iii_points is not None or {"annex_iii_points", "annex_i_product", "possible_prohibited_practices"} & set(request.answers):
        return None
    typed = typed_text(request.description)
    subjects = [use for entry in answer["system"]["understood"] for use in SUBJECT_USES.get(entry["fact"], ())] if typed else []
    options: list[dict[str, Any]] = []
    names = load_bank()["categories"]
    for use in subjects or likely_uses(request.description):
        kind, _, code = use.partition(":")
        if kind == "annex_iii":
            options.append({"value": code, "label": str(names[use]["label"]), "facts": {"annex_iii_points": [code]}})
        elif kind == "art5":
            options.append({"value": code, "label": BANNED_USES[code], "facts": {"annex_iii_points": [], "possible_prohibited_practices": [code]}})
        else:
            options.append({"value": "annex_i", "label": PRODUCT_USE, "facts": {"annex_iii_points": [], "annex_i_product": True}})
    if not options:
        return None
    options.append({"value": "none", "label": "None of these", "facts": {"annex_iii_points": []}})
    # The page says "No AI system described" when all that was read is its own title, so the visitor's words go along.
    system = {**answer["system"], "understood": [{"fact": "Looks like a use that can have strict rules", "phrase": typed}]}
    return {
        "status": "needs_input", "system": system, "question": {"id": "annex_iii_area", "question": SECOND_LOOK, "options": options},
        "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "deadlines": [], "omnibus_changes": 0,
        "candidate_uses": [], "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


def _school_or_work_question(answer: dict[str, Any], found: other_laws.Found) -> dict[str, Any] | None:
    """Watching students during tests and watching how people work are high-risk, so ask for that fact before anything else."""
    uses = _candidate_uses({"area_to_confirm": ["3(d)"] if found.about == "school" else ["4(b)"]})
    if not uses:
        return None
    missing = {"id": "annex_iii_area", "question": "Which Annex III activity does the system support?"}
    return {
        "status": "needs_input", "system": {**answer["system"], "annex_iii_points": []},
        "question": {**missing, "options": [{"value": u["point_code"], "label": u["label"], "facts": {"annex_iii_points": [u["point_code"]]}} for u in uses]
                     + [{"value": "none", "label": "None of these", "facts": {"annex_iii_points": []}}]},
        "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "deadlines": [], "omnibus_changes": 0,
        "candidate_uses": uses, "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
    }


# Annex I Section B: vehicles, aviation, rail and marine equipment are regulated through their own type-approval laws.
_SECTION_B = re.compile(
    r"\b(?:cars?|vehicles?|trucks?|lorr(?:y|ies)|(?:mini)?buses|coaches|motorcycles?|tractors?|trailers?|aircraft|aeroplanes?|"
    r"airplanes?|drones?|unmanned aircraft|helicopters?|(?:passenger|freight|high-speed) trains?|railways?|rail systems?|"
    r"rolling stock|locomotives?|trams?|ships?|vessels?|bus|motorbikes?|mopeds?|planes?|ferr(?:y|ies)|" + annex_i_route.VANS + "|"
    r"marine equipment|self-driving|robo-?taxis?|autonomous driving|driver assistance|"
    r"fahrzeug\w*|lkw|pkw|selbstfahrend\w*|autonome\w* auto\w*|spurhalte\w*|notbrems\w*|flugzeug\w*|drohnen?|voitures?|véhicules?|camions?|freinage d['’]urgence|coches?|vehículos?|camiones|frenada d['’e ]+emerg[eè]nci\w*|cotxes?|"
    r"veicol[oi]|guida autonoma|frenata d['’]emergenza)\b")
SECTION_B_WHY = (
    "Article 2(2): for high-risk AI in products covered by the Union harmonisation legislation listed in Section B of "
    "Annex I (such as motor vehicles, agricultural vehicles, civil aviation, rail and marine equipment), only Article "
    "6(1), Article 60a and Articles 102 to 112 of the AI Act apply. The high-risk requirements reach these products "
    "through the sector's own type-approval rules, which Articles 102 to 109 amend, so the AI Act duties are not listed "
    "here. Check the type-approval rules for your product.")
# Article 1(41) of Regulation (EU) 2026/1744 deleted machinery from Section A of Annex I and listed the Machinery
# Regulation as point 21 of Section B. Its Article 3 lets the Commission add the matching requirements to the Machinery Regulation.
MACHINERY_IN_SECTION_B_FROM = date(2026, 7, 27)
MACHINERY_WHY = (
    "Article 2(2): machinery under Regulation (EU) 2023/1230 is listed in Section B of Annex I (point 21) since the "
    "Digital Omnibus on AI, Regulation (EU) 2026/1744, so only Article 6(1), Article 60a and Articles 102 to 112 of the "
    "AI Act apply. The matching requirements come through delegated acts under the Machinery Regulation, which must "
    "apply by 2 August 2028, so the AI Act duties are not listed here. Check the Machinery Regulation for your product.")


def section_b(result: dict[str, Any], text: str, as_of: date | None = None) -> dict[str, Any]:
    """Article 2(2): an Annex I high-risk result for a Section B product carries no direct AI Act duties."""
    verdict = result.get("verdict") or {}
    lowered = text.lower()
    # "Annex I" must not match inside "Annex III" (an Annex III verdict is never a Section B product).
    if not re.search(r"\bAnnex I\b", str(verdict.get("plain_label", ""))) or annex_i_route.section_a_product(lowered):
        return result
    if (as_of or date.today()) >= MACHINERY_IN_SECTION_B_FROM and annex_i_route.machinery(lowered):
        return _as_section_b(result, machinery=True)
    if not _SECTION_B.search(annex_i_route.mask_everyday_words(lowered)) and not annex_i_route.vehicle_function(lowered):
        return result
    return _as_section_b(result)


def _as_section_b(result: dict[str, Any], machinery: bool = False) -> dict[str, Any]:
    verdict = result.get("verdict") or {}
    article = "Article 2(2)"
    law = "the Machinery Regulation" if machinery else "sector type-approval law"
    return {
        **{key: value for key, value in result.items() if key != "market_surveillance_authority"},
        "verdict": {**verdict, "plain_label": f"High-risk product AI regulated through {law} (Article 2(2) and Annex I, Section B)",
                    "why": MACHINERY_WHY if machinery else SECTION_B_WHY,
                    "legal_basis": [article, "Article 6(1)", "Annex I, Section B", "Articles 102 to 112"]},
        "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "deadlines": [],
        "citations": [{"article": article, "eurlex_url": official_article_url(article)}],
    }


# Article 50(1) binds the provider of a system that talks to people. Whoever buys the chatbot gets no duty from it, but should know.
CHATBOT_DEPLOYER_WHY = (
    "No higher-risk trigger was selected from the supplied facts. People talk to this AI, and it is the provider who must build it so that "
    "they are told (Article 50(1)): ask the provider how that notice is shown. Other Act requirements may still apply.")
# Both duties of the Article 6(3) route bind "a provider who considers" its system not high-risk, never the deployer.
PROVIDER_ONLY_EXCEPTION_DUTIES = ("article_6_4_assessment_record", "article_49_2_exception_registration")
DEPLOYER_EXCEPTION_LABEL = "Not high-risk under Article 6(3), if the provider has documented and registered that (Articles 6(4) and 49(2))"
DEPLOYER_EXCEPTION_WHY = (
    "The confirmed facts fit an Article 6(3) exception, but only the provider can rely on it. Ask the provider for its "
    "documented assessment (Article 6(4)) and for its entry in the EU database (Article 49(2)). Until you have both, "
    "plan for the high-risk duties of a deployer.")


def deployer_exception(result: dict[str, Any], screen: dict[str, Any]) -> dict[str, Any]:
    """An Article 6(3) result for a deployer: what to ask the provider, without the provider's own two duties."""
    ids = list(result.get("duty_ids") or [])
    if (result.get("system") or {}).get("role") != "deployer" or not set(ids) & set(PROVIDER_ONLY_EXCEPTION_DUTIES):
        return result
    kept = [i for i in ids if i not in PROVIDER_ONLY_EXCEPTION_DUTIES]
    groups = [(g, [i for i in g.get("duty_ids") or [] if i not in PROVIDER_ONLY_EXCEPTION_DUTIES])
              for g in screen.get("duties_by_deadline") or [] if g.get("date")]
    groups = [(g, own) for g, own in groups if own]
    upcoming = next(((g, own) for g, own in groups if g.get("status") == "upcoming"), None)
    verdict = result.get("verdict") or {}
    if verdict.get("label") != "HIGH-RISK":  # a regulated product stays high-risk under Article 6(1) whatever Article 6(3) says
        verdict = {**verdict, "plain_label": DEPLOYER_EXCEPTION_LABEL, "why": DEPLOYER_EXCEPTION_WHY}
    return {
        **result,
        "verdict": verdict,
        "duties": [d for d in result["duties"] if d["id"] not in PROVIDER_ONLY_EXCEPTION_DUTIES],
        "duty_ids": kept, "duty_count": len(kept),
        "deadlines": [{"date": g["date"], "duty_count": len(own)} for g, own in groups],
        "next_deadline": {"date": upcoming[0]["date"], "days": upcoming[0]["countdown_days"],
                          "duty_count": len(upcoming[1])} if upcoming else None,
    }


class ForgeClassifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: str = Field(min_length=1, max_length=10_000)
    title: str | None = Field(default=None, max_length=255)
    role: Literal["provider", "deployer"] | None = None
    annex_iii_points: list[str] | None = Field(default=None, max_length=10)
    answers: dict[str, Any] = Field(default_factory=dict, max_length=40)
    as_of: date | None = None
    # The compliance plan needs every duty; panels and the agent get the first MAX_DUTIES.
    all_duties: bool = False
    # The Annex I product route (which product act, Article 43(3), Article 11(2), Section B scope) is an admin opt-in,
    # off by default: only then can an Article 6(1) result ask which Annex I act applies.
    annex_i_route: bool = False
    # Financial-sector notes (Articles 17(4), 18(3), 19(2), 26(5), 72(4), 74(6)) are an admin opt-in, off by default:
    # only then does a bank or insurer text get the one confirming question.
    financial_sector_rules: bool = False

    @field_validator("answers")
    @classmethod
    def small_answers(cls, value: dict[str, Any]) -> dict[str, Any]:
        """Answers are booleans, short codes or short lists of codes; anything bigger is not a fact."""
        for key, item in value.items():
            if key in LIST_ANSWERS and not isinstance(item, (list, type(None))):
                raise ValueError(f"Answer '{key}' must be a short list of codes.")
            if key in CODE_ANSWERS and not isinstance(item, (str, type(None))):
                raise ValueError(f"Answer '{key}' must be one code.")
            if isinstance(item, str) and len(item) > 200:
                raise ValueError(f"Answer '{key}' is too long.")
            if isinstance(item, list) and (len(item) > 20 or any(not isinstance(x, str) or len(x) > 60 for x in item)):
                raise ValueError(f"Answer '{key}' must be a short list of codes.")
            if isinstance(item, dict):
                raise ValueError(f"Answer '{key}' must not be an object.")
        return value


def _sure(facts: dict[str, Any], key: str) -> bool:
    return float((facts.get("fact_confidence") or {}).get(key, 1.0) or 0.0) >= SURE


def _understood(facts: dict[str, Any]) -> list[dict[str, str]]:
    """What was read from the text, each with the user's own phrase that led to it."""
    out: list[dict[str, str]] = []
    for key, reason in (facts.get("fact_reasons") or {}).items():
        phrase = str(reason).removeprefix("Matched phrase: ").strip()
        if key.startswith("topic:"):
            topic = next((t for t in facts.get("topics") or [] if t.get("id") == key[6:]), None)
            label = str(topic["label"]) if topic else key[6:].replace("_", " ")
        elif key == "role":
            label = {"provider": "You build the AI, or have it built, under your name", "deployer": "You use an AI built by someone else"}.get(
                str(facts.get("role")), "Role")
        else:
            label = key.replace("_", " ")
        out.append({"fact": label, "phrase": phrase})
    return out[:8]


_PRACTICE_ARTICLE = {
    "manipulation_or_deception": "Article 5(1)(a)", "exploitation_of_vulnerability": "Article 5(1)(b)",
    "social_scoring": "Article 5(1)(c)", "predictive_crime_risk": "Article 5(1)(d)", "untargeted_facial_scraping": "Article 5(1)(e)",
    "emotion_workplace_or_school": "Article 5(1)(f)", "sensitive_biometric_inference": "Article 5(1)(g)",
    "real_time_remote_biometric": "Article 5(1)(h)",
    "nonconsensual_intimate_material": "Article 5(1)(ba)", "child_sexual_abuse_material_generation": "Article 5(1)(bb)",
}
_FLAG_PROVISION = {
    "annex_i_product": "Article 6(1) and Annex I", "direct_human_interaction": "Article 50(1)",
    "generates_synthetic_content": "Article 50(2)", "emotion_recognition": "Article 50(3)",
    "biometric_categorisation": "Article 50(3)", "provides_gpai_model": "Article 53 (general-purpose AI model)",
}


def quote(description: str, phrase: str, around: int = 2) -> str | None:
    """The user's own words around a matched phrase, as written (case kept), a couple of words either side.
    The extra words come from the same line, so a title never runs into the first words of the description."""
    found = re.search(re.escape(phrase), description, re.IGNORECASE) if phrase else None
    if not found:
        return None
    line_start = description.rfind("\n", 0, found.start()) + 1
    line_end = description.find("\n", found.end())
    words = list(re.compile(r"\S+").finditer(description, line_start, line_end if line_end >= 0 else len(description)))
    first = next((i for i, w in enumerate(words) if w.end() > found.start()), 0)
    last = next((i for i, w in enumerate(words) if w.end() >= found.end()), len(words) - 1)
    lo, hi = max(0, first - around), min(len(words) - 1, last + around)
    text = description[words[lo].start():words[hi].end()].strip(" ,;:()\"'")
    return re.sub(r"[.!?]+$", "", text)


def triggers(facts: dict[str, Any], payload: AuditProfilePayload, description: str) -> list[dict[str, str]]:
    """Which words in the text led to each decisive provision: Article 5 practices, Annex III and I, Article 50, GPAI.
    Only provisions the final profile still holds are listed, so an answered question never leaves a stale quote."""
    out: list[dict[str, str]] = []
    # Marking what the AI makes binds its provider (Article 50(2)). Whoever uses it for a deep fake or for news on public
    # matters has another duty for the same words: to say so (Article 50(4)).
    discloses = payload.role == "deployer" and payload.public_interest_text is True
    for key, reason in (facts.get("fact_reasons") or {}).items():
        phrase = str(reason).removeprefix("Matched phrase: ").strip()
        provision = None
        if key.startswith("Annex III ") and key.removeprefix("Annex III ") in (payload.annex_iii_points or []):
            provision = f"Annex III point {key.removeprefix('Annex III ')}"
        elif key.startswith("Article 5: ") and key.removeprefix("Article 5: ") in (payload.possible_prohibited_practices or []):
            provision = _PRACTICE_ARTICLE.get(key.removeprefix("Article 5: "), "Article 5")
        elif discloses and key in ("generates_synthetic_content", "public_interest_text"):
            provision = "Article 50(4)"
        elif key in _FLAG_PROVISION and getattr(payload, key, False) is True:
            provision = _FLAG_PROVISION[key]
        words = quote(description, phrase) if provision else None
        if provision and words and all(t["provision"] != provision for t in out):
            out.append({"quote": words, "phrase": phrase, "provision": provision})
    order = ("Article 5", "Annex III", "Article 6(1)", "Article 50", "Article 53")

    def rank(t: dict) -> int:
        # "Article 5" must not match "Article 50(3)".
        return next((i for i, p in enumerate(order) if re.match(re.escape(p) + r"(?!\d)", t["provision"])), 9)

    return sorted(out, key=rank)[:5]


def _candidate_uses(facts: dict[str, Any]) -> list[dict[str, Any]]:
    """Annex III uses for the caller to confirm when none was certain: the ones the words name, then the matcher's."""
    names = load_bank()["categories"]
    out = [{"point_code": code, "label": str(names[f"annex_iii:{code}"]["label"]), "confidence": SURE}
           for code in facts.get("area_to_confirm") or [] if f"annex_iii:{code}" in names]
    for choice in (facts.get("intent_match") or {}).get("choices") or []:
        category = str(choice.get("category", ""))
        if category.startswith("annex_iii:") and category.removeprefix("annex_iii:") not in {use["point_code"] for use in out}:
            out.append({"point_code": category.removeprefix("annex_iii:"), "label": str(choice.get("label", "")),
                        "confidence": round(float(choice.get("confidence") or 0.0), 3)})
    return out[:3]


def _uses_no_rule_confirms(facts: dict[str, Any]) -> list[dict[str, Any]]:
    """The use that the matcher alone is sure of. Without it "AI that recognises people in the street" got a question whose only answer was "None of these"."""
    names = load_bank()["categories"]
    return [{"point_code": code, "label": str(names[f"annex_iii:{code}"]["label"])}
            for code in facts.get("annex_iii_points") or [] if f"annex_iii:{code}" in names][:3]


# Article 6(1) makes an Annex I product's AI high-risk only when the product needs a third-party conformity
# assessment. Most toys are self-assessed under the Toy Safety Directive, so "a talking toy" alone is asked, not assumed.
ANNEX_I_QUESTION = {
    "id": "annex_i_product",
    "label": "Regulated product",
    "question": ("Is the AI a safety component of the product (or the product itself), and must the product pass a "
                 "third-party (notified body) conformity assessment under EU product law?"),
}
ANNEX_I_OPTIONS = [
    {"value": "yes", "label": "Yes, a notified body assesses it", "facts": {"annex_i_product": True}},
    {"value": "no", "label": "No, or we self-assess it", "facts": {"annex_i_product": False}},
]
_TOY_ONLY = re.compile(r"\b(?:toys?|teddy(?: bear)?|dolls?)\b", re.IGNORECASE)
_ANNEX_I_STRONG = re.compile(r"notified body|third-party conformity|third party conformity|safety component|"
                             r"toy safety|ce[- ]mark|medical device|\bmdr\b|\bivdr\b|type approval", re.IGNORECASE)


def _annex_i_unconfirmed(payload: AuditProfilePayload, request: ForgeClassifyRequest, text: str) -> bool:
    """True when Annex I was read only from a toy word or from a title of a few words, so the decisive Article 6(1)(b) condition is unknown.
    A ban is decided without it."""
    return (bool(payload.annex_i_product) and "annex_i_product" not in request.answers and not payload.possible_prohibited_practices
            and (bool(_TOY_ONLY.search(text)) or names_a_product(text)) and not _ANNEX_I_STRONG.search(text))


def _question(missing: dict[str, Any], facts: dict[str, Any]) -> dict[str, Any]:
    options: list[dict[str, Any]]
    if missing["id"] == "annex_i_product":
        options = ANNEX_I_OPTIONS
    elif missing["id"] == "role":
        options = ROLE_OPTIONS
    elif missing["id"] == "human_final_decision":
        options = YES_NO
    elif missing["id"] == "annex_iii_area":
        options = [{"value": c["point_code"], "label": c["label"], "facts": {"annex_iii_points": [c["point_code"]]}}
                   for c in _candidate_uses(facts) or _uses_no_rule_confirms(facts)]
        options.append({"value": "none", "label": "None of these", "facts": {"annex_iii_points": []}})
    else:
        options = []
    return {"id": missing["id"], "question": missing["question"], "options": options}


def build_profile(request: ForgeClassifyRequest, facts: dict[str, Any],
                  rule_points: set[str] | None = None) -> tuple[AuditProfilePayload, dict[str, Any]]:
    """Turn intake facts plus the caller's answers into a screening profile."""
    answers = dict(request.answers)
    unknown = sorted(set(answers) - set(ANSWERABLE_FACTS) - {"role", "annex_iii_points"})
    if unknown:
        raise ValueError(f"Unknown answer keys: {', '.join(unknown)}.")
    role = request.role or answers.pop("role", None)
    if role is None and facts.get("role") and not facts.get("role_unclear") and _sure(facts, "role"):
        role = facts["role"]
    if role not in (None, "provider", "deployer"):
        raise ValueError("role must be 'provider' or 'deployer'.")
    points = request.annex_iii_points if request.annex_iii_points is not None else answers.pop("annex_iii_points", None)
    answers.pop("annex_iii_points", None)
    area_unclear = False
    if points is None:
        confidence = (facts.get("fact_confidence") or {}).get("annex_iii_points") or {}
        points = [str(c) for c in facts.get("annex_iii_points") or [] if float(confidence.get(c, 1.0)) >= SURE]
        if rule_points is not None:
            # A use suggested only by the similarity matcher (no keyword in the text) is asked, never assumed:
            # "read supplier invoices" must not become credit scoring because the sentences look alike.
            guessed = [code for code in points if code not in rule_points]
            points = [code for code in points if code in rule_points]
            area_unclear = bool(guessed) and not points
    values: dict[str, Any] = {key: facts[key] for key in PROFILE_FACTS if key in facts}
    # Financial status is never inferred from text or an optional language model.
    values.pop("financial_sector", None)
    values.update(answers)
    # With the setting off, an answer from an earlier opt-in (or a what-if) changes nothing.
    if not request.financial_sector_rules:
        values.pop("financial_sector", None)
    # Annex III 1(b) and 1(c) are, by definition, biometric categorisation and emotion recognition systems, so the
    # Article 50(3) notice applies to their deployers even when the text never set the transparency fact.
    for code, fact in (("1(b)", "biometric_categorisation"), ("1(c)", "emotion_recognition")):
        if code in points and fact not in answers:
            values[fact] = True
    # Article 86: a person affected by a deployer's decision based on an Annex III system (other than point 2) may ask
    # for an explanation. The Forge flow never asks this, so it is assumed for deployers unless the caller answered it.
    if (role == "deployer" and any(not str(code).startswith("2") for code in points)
            and "affected_person_explanation_trigger" not in answers):
        values["affected_person_explanation_trigger"] = True
    # Same rule as the intake (actpath/extraction.py): a narrow Article 6(3) task with a person making the final
    # decision meets both exception conditions, unless the caller answered them separately.
    if values.get("exception_task_codes") and values.get("human_final_decision") is True:
        for key in ("exception_no_significant_risk", "exception_no_material_influence"):
            if key not in answers:
                values[key] = True
    title = (request.title or request.description.strip().split("\n")[0].split(".")[0])[:80] or "AI system"
    payload = AuditProfilePayload.model_validate({
        **values,
        "system_name": title,
        "system_description": request.description.strip(),
        "intended_purpose": request.description.strip(),
        "annex_iii_points": list(points),
        "role": role,
        "role_unclear": role is None,
        "area_unclear": area_unclear,
    })
    screen_facts = {
        "role": payload.role,
        "role_unclear": payload.role is None,
        "annex_iii_points": payload.annex_iii_points,
        "exception_task_codes": payload.exception_task_codes,
        "human_final_decision": payload.human_final_decision,
        "human_decision_unclear": bool(payload.exception_task_codes and payload.human_final_decision is None),
        "area_unclear": payload.area_unclear,
    }
    return payload, screen_facts


# Provisions that decide the risk tier (prohibitions, high-risk classification, transparency, GPAI): listed first,
# so the short list a panel or an agent shows still names the reason for the verdict.
_DECISIVE = re.compile(r"\b(?:Annex\s+I{1,3}\b|Articles?\s+(?:5|6|50|51|52|53|55)\b)")
_FIRST_FOR = {  # the provision that makes the verdict goes before the ones next to it
    "HIGH-RISK": re.compile(r"\bAnnex\s+I{1,3}\b|\bArticles?\s+(?:6\(|2\(2\))"),
    "PROHIBITED": re.compile(r"\bArticles?\s+5\b"),
    "TRANSPARENCY": re.compile(r"\bArticles?\s+50\b"),
}


def decisive_first(legal_basis: list[str], label: str = "") -> list[str]:
    first = _FIRST_FOR.get(label, _DECISIVE)
    return sorted(legal_basis, key=lambda entry: 0 if first.search(str(entry)) else 1 if _DECISIVE.search(str(entry)) else 2)


# Article 5(1) point per prohibited practice the profile names.
_PRACTICE_POINT = {
    "manipulation_or_deception": "a", "exploitation_of_vulnerability": "b", "social_scoring": "c",
    "predictive_crime_risk": "d", "untargeted_facial_scraping": "e", "emotion_workplace_or_school": "f",
    "sensitive_biometric_inference": "g", "real_time_remote_biometric": "h",
}
_ART5_POINT = re.compile(r"^Article 5\(1\)(?:\(([a-h])\)|, point ([a-h]))")
_ANNEX_III_POINT = re.compile(r"^Annex III, point (\d+(?:\([a-z]\))?)$")


# Articles these verdicts can rest on. The graph paths also reach neighbouring provisions (a spam filter reached
# Article 90, a parcel forecast Annex III point 3(c)), and a reader would take them for the sources of the verdict.
_VERDICT_ARTICLES = {
    "MINIMAL": {3, 4, 50, 95, 113},
    "TRANSPARENCY": {3, 4, 5, 50, 95, 113},
    "PROHIBITED": {3, 4, 5, 50, 95, 113},
}
# A high-risk system rests on the other tiers only when the profile names them.
_TRANSPARENCY_FACTS = ("direct_human_interaction", "generates_synthetic_content", "emotion_recognition", "biometric_categorisation", "public_interest_text")
_LEADING_ARTICLE = re.compile(r"^Articles?\s+(\d+)\b(?!.*, Regulation \(EU\) (?!2024/1689))")
_GDPR_POINT = re.compile(r"^Article 4, point \d+$")  # GDPR Article 4(4), profiling: Article 4 of the AI Act has no points
# A minimal-risk result can rest on the exception that these points name, when the text is about it.
_POINTS_WITH_EXCEPTION = {
    "1(a)": re.compile(r"biometr|\bfac(?:e|es|ial)\b|fingerprint|iris|voice|identit|unlock|\blog ?in|gesicht|visage|rostro|\bcara|empremt|huella|volto", re.IGNORECASE),
    "5(b)": re.compile(r"credit|kredit|crédit|crèdit|fraud|frau|betrug|frod|loan|lend|financ|bank|banc", re.IGNORECASE),
    "7(d)": re.compile(r"travel|passport|visa|border|migra|asyl", re.IGNORECASE),
    "8(b)": re.compile(r"elect|élect|elecc|elett|\bvot|\bwahl|wähler|campaign|politic|referend|\bpart(?:y|ies)\b", re.IGNORECASE),
}


def _tier_applies(article: int, entry: str, payload: AuditProfilePayload) -> bool:
    if article == 5:
        return bool(payload.possible_prohibited_practices)
    if article == 6:  # "Article 6, point c" is GDPR Article 6(1)(c)
        return not re.match(r"Article 6, point", entry)
    if article == 50:
        return any(getattr(payload, fact) for fact in _TRANSPARENCY_FACTS)
    if 51 <= article <= 56:
        return payload.provides_gpai_model or payload.gpai_systemic_risk
    return article != 7  # the Commission's power to amend Annex III


def relevant_basis(legal_basis: list[str], payload: AuditProfilePayload, label: str = "") -> list[str]:
    """The graph paths also pass through neighbouring provisions. Keep only the Article 5 points of the practices the
    profile names and the Annex III points it confirmed, so an agent quoting the first entries cites the right ones."""
    letters = {_PRACTICE_POINT[p] for p in payload.possible_prohibited_practices or [] if p in _PRACTICE_POINT}
    points = set(payload.annex_iii_points or [])
    allowed = _VERDICT_ARTICLES.get(label)
    kept = []
    for entry in legal_basis:
        if str(entry).startswith("Original Article") or _GDPR_POINT.match(str(entry)):
            continue
        if re.match(r"Annex X", str(entry)) and not (payload.provides_gpai_model or payload.gpai_systemic_risk):
            continue  # Annexes XI to XIII: the papers of general-purpose models
        leading = _LEADING_ARTICLE.match(str(entry))
        if allowed and (leading and int(leading.group(1)) not in allowed or "Article 6(1)" in str(entry)):
            continue
        if label == "HIGH-RISK" and leading and "Annex" not in str(entry) and not _tier_applies(int(leading.group(1)), str(entry), payload):
            continue
        art5 = _ART5_POINT.match(str(entry))
        if art5 and letters and (art5.group(1) or art5.group(2)) not in letters:
            continue
        if art5 and not letters and label == "TRANSPARENCY" and not (payload.emotion_recognition or payload.biometric_categorisation):
            continue  # the search also reads the text, so "Annex III" in a comment brings up a neighbour
        annex = _ANNEX_III_POINT.match(str(entry))
        if annex and points and annex.group(1) not in points:
            continue
        if annex and not points and label in {"MINIMAL", "TRANSPARENCY", "PROHIBITED"}:
            exception = _POINTS_WITH_EXCEPTION.get(annex.group(1))
            if exception is None or not exception.search(payload.system_description):
                continue
        kept.append(entry)
    return kept


_OTHER_REGULATION = re.compile(r"Regulation \(EU\) (?!2024/1689)\d{4}/\d+")
_ANNEX = re.compile(r"^Annex\s+([IVX]+)\b")


def basis_url(article: str) -> str | None:
    """EUR-Lex link for a legal-basis entry of the AI Act; None for another act's article, so no wrong link."""
    if _OTHER_REGULATION.search(article):
        return None
    annex = _ANNEX.match(article.strip())
    if annex:
        return ("https://eur-lex.europa.eu/legal-content/EN/TXT/?uri="
                f"CELEX%3A02024R1689-20260727#anx_{annex.group(1)}")
    first = re.search(r"\bArticles?\s+(\d+)\b", article)
    return official_article_url(f"Article {first.group(1)}") if first else None


def compact(screen: dict[str, Any], payload: AuditProfilePayload, facts: dict[str, Any],
            point_titles: dict[str, dict[str, str]], max_duties: int | None = MAX_DUTIES) -> dict[str, Any]:
    verdict = screen.get("verdict")
    duties = screen.get("duties") or []
    citations: dict[str, str | None] = {}
    # The verdict's own legal basis comes first, so the decisive article is always linked, not only the duties.
    label = str((verdict or {}).get("label") or "").upper()
    basis = decisive_first(relevant_basis((verdict or {}).get("legal_basis") or [], payload, label), label)[:8]
    for article in basis:
        url = basis_url(str(article))
        if url:
            citations.setdefault(str(article), url)
    for duty in duties:
        citations.setdefault(str(duty["article"]), duty.get("eurlex_url"))
    upcoming = [g for g in screen.get("duties_by_deadline") or [] if g.get("status") == "upcoming"]
    verified = [d for d in duties if d.get("verified")]
    provenance = screen.get("provenance") or {}
    return {
        "status": "classified",
        "system": {
            "title": payload.system_name,
            "role": payload.role,
            "annex_iii_points": [{"point_code": code, **point_titles.get(code, {})} for code in payload.annex_iii_points],
            "understood": _understood(facts),
        },
        "question": None,
        "verdict": {
            "label": verdict["label"],
            "plain_label": verdict["plain_label"],
            "why": CHATBOT_DEPLOYER_WHY if verdict["label"] == "MINIMAL" and payload.role == "deployer" and payload.direct_human_interaction else verdict["why"],
            "legal_basis": basis,
            "triggers": triggers(facts, payload, payload.system_description),
            "verified": bool(verdict.get("verified")),
        } if verdict else None,
        "duties": [{
            "id": d["id"], "title": d["plain_title"], "summary": d["plain_summary"], "article": d["article"],
            "eurlex_url": d.get("eurlex_url"), "applies_from": d.get("applies_from"),
            "in_force": bool(d.get("in_force_on_as_of")), "verified": bool(d.get("verified")),
            **({"financial_sector_note": d["financial_sector_note"]} if d.get("financial_sector_note") else {}),
        } for d in duties[:max_duties]],
        "duty_count": len(duties),
        # Every duty id, also those cut from "duties", so the what-if tool can diff complete sets.
        "duty_ids": [str(d["id"]) for d in duties],
        "next_deadline": {
            "date": upcoming[0]["date"], "days": upcoming[0]["countdown_days"],
            "duty_count": len(upcoming[0]["duty_ids"]),
        } if upcoming else None,
        # Every date on which duties apply (also for duties cut from "duties"), for the register's law timeline.
        "deadlines": [{"date": g["date"], "duty_count": len(g.get("duty_ids") or [])}
                      for g in screen.get("duties_by_deadline") or [] if g.get("date")],
        "omnibus_changes": len(screen.get("omnibus_changes") or []),
        **({"market_surveillance_authority": screen["market_surveillance_authority"]}
           if screen.get("market_surveillance_authority") else {}),
        "candidate_uses": [] if payload.annex_iii_points else _candidate_uses(facts),
        "citations": [{"article": a, "eurlex_url": u} for a, u in list(citations.items())[:12]],
        "provenance": {
            "graph_version": (screen.get("meta") or {}).get("graph_version"),
            "store_sha256": provenance.get("store_sha256"),
            "as_of": (screen.get("meta") or {}).get("as_of_date"),
            "cypher_queries": screen.get("cypher_queries"),
            "verified_claims": len(verified) + int(bool(verdict and verdict.get("verified"))),
            "total_claims": len(duties) + int(bool(verdict)),
        },
        "disclaimer": DISCLAIMER,
        "web_app_url": WEB_APP_URL,
    }


# ---- "What would take it out of high-risk?": the Article 6(3) route, read from the graph --------------------------

ARTICLE_6_3_TASKS = ("narrow_procedural", "improve_human_work", "pattern_detection", "preparatory")
ARTICLE_6_3_NODES = ["text_art_6_par_3", "text_art_6_par_4", "text_art_49_par_2", "profiling_natural_persons",
                     *(f"exception_{code}" for code in ARTICLE_6_3_TASKS)]
ARTICLE_6_3_CAVEAT = (
    "Article 6(3) is a narrow exception for Annex III systems. Only the provider can rely on it: it must assess the "
    "system, document that assessment before placing it on the market or putting it into service (Article 6(4)) and "
    "register the system in the EU database (Article 49(2)). A market surveillance authority can review the "
    "classification (Article 80). This is a hypothetical check, not a finding that the exception applies. "
    "Legal information, not legal advice."
)


# Ranking, scoring or assessing people is profiling (GDPR Article 4(4)): the intake only sets the fact on explicit
# wording, so the guide also reads it here and treats the route as closed rather than suggest an exception.
def profiling_words(description: str) -> str | None:
    found = profiling_phrase(description or "")
    return quote(description, found, around=0) if found else None


def article_6_3_guide(result: dict[str, Any], payload: AuditProfilePayload) -> dict[str, Any] | None:
    """Whether the Article 6(3) route is open for this high-risk result, and why not when it is closed."""
    verdict = result.get("verdict") or {}
    if result.get("status") != "classified" or verdict.get("label") != "HIGH-RISK" or not payload.annex_iii_points:
        return None
    blocked = None
    words = profiling_words(payload.system_description)
    if payload.profiles_natural_persons or words:
        blocked = "profiling"
    elif payload.annex_i_product and not payload.annex_i_non_safety_only_use:
        blocked = "annex_i"
    return {"open": blocked is None, "blocked_by": blocked, "role": payload.role, "profiling_quote": words}


def fill_article_6_3(guide: dict[str, Any], nodes: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """The Article 6(3) test, its four tasks and what using it costs, all quoted from the graph."""
    def node(node_id: str) -> dict[str, Any]:
        return nodes.get(node_id) or {}

    test = node("text_art_6_par_3")
    out: dict[str, Any] = {
        **guide,
        "test": test.get("summary"),
        "url": test.get("url"),
        "tasks": [],
        "if_used": [
            {"article": "Article 6(4)", "text": node("text_art_6_par_4").get("summary"), "url": node("text_art_6_par_4").get("url")},
            {"article": "Article 49(2)", "text": node("text_art_49_par_2").get("summary"), "url": node("text_art_49_par_2").get("url")},
        ],
        "caveat": ARTICLE_6_3_CAVEAT,
    }
    if guide["blocked_by"] == "profiling":
        said = f' ("{guide["profiling_quote"]}")' if guide.get("profiling_quote") else ""
        out["why_closed"] = ("An AI system listed in Annex III that performs profiling of natural persons (GDPR Article 4(4)) "
                             "is always considered high-risk, so none of the exceptions applies (Article 6(3), last subparagraph). "
                             f"The description says the system evaluates people{said}. Evaluating people's "
                             "personal aspects, such as ranking or scoring them, is profiling, so the exception cannot "
                             "apply while the system does that. If it does not evaluate people, describe what it does "
                             "more precisely and check again.")
    elif guide["blocked_by"] == "annex_i":
        out["why_closed"] = ("The system is also high-risk as an Annex I product (Article 6(1)). Article 6(3) only covers "
                             "the Annex III route, so the product route still applies.")
    if guide["open"]:
        for code in ARTICLE_6_3_TASKS:
            task = node(f"exception_{code}")
            if not task:
                continue
            out["tasks"].append({
                "code": code,
                "article": task.get("article"),
                "title": task.get("title"),
                "summary": task.get("summary"),
                # For compare-what-if: the same system, limited to this task, with no significant risk of harm, no
                # material influence on the decision (a person decides), and no profiling.
                "change": {"exception_task_codes": [code], "exception_no_significant_risk": True,
                           "exception_no_material_influence": True, "human_final_decision": True,
                           "profiles_natural_persons": False},
            })
    if guide["role"] == "deployer":
        out["deployer_note"] = ("Only the provider can classify its system as not high-risk under Article 6(3). As a "
                                "deployer, ask the provider whether it registered the system under Article 49(2).")
    out.pop("profiling_quote", None)
    return out


def product_route(result: dict[str, Any], text: str, answer: Any, payload: AuditProfilePayload,
                  as_of: date | None, database: Any) -> dict[str, Any]:
    """Article 6(1) results: add the Annex I product route, or ask which Annex I act applies. Never changes duties,
    except that a confirmed Section B product gets the Article 2(2) treatment that section_b() gives cars."""
    from actpath.db import read_connection
    from actpath.graph_audit import APPLICATION_VERSION_QUERY

    verdict = result.get("verdict") or {}
    if verdict.get("label") != "HIGH-RISK" or not re.search(r"\bAnnex I\b", str(verdict.get("plain_label", ""))):
        return result
    day = as_of or date.today()
    known_on = payload.as_known_on or day
    with read_connection(database) as connection:
        rows = connection.execute("MATCH (n:LegalNode) WHERE n.id IN $ids RETURN n",
                                  {"ids": annex_i_route.ROUTE_NODE_IDS}).fetchall()
        dates = connection.execute(APPLICATION_VERSION_QUERY, {"schedule": "annex_i", "as_of": day.isoformat(),
                                                               "as_known_on": known_on.isoformat()}).fetchall()
    nodes = {str(row["n"]["id"]): dict(row["n"].properties) for row in rows}
    application = dict(dates[0]["application"].properties) if dates else None
    entries = annex_i_route.annex_i_entries(str((nodes.get(annex_i_route.ANNEX_I_NODE) or {}).get("verbatim_text") or ""))
    if not entries:
        return result
    if answer is not None:
        if answer == annex_i_route.NONE_LISTED:
            entry = None
        elif str(answer).isdigit() and int(answer) in entries:
            entry = int(answer)
        else:
            raise ValueError("annex_i_act must be an Annex I point number or 'none'.")
        found = [entry] if entry else []
    else:
        found = annex_i_route.candidates(text, entries)
        entry = found[0] if len(found) == 1 else None
    already_b = "Section B" in str(verdict.get("plain_label", ""))
    in_b = already_b or (bool(found) and all(annex_i_route.section_of(e) == "B" for e in found))
    if answer is None and entry is None and not in_b:
        return {
            "status": "needs_input", "system": result["system"], "question": annex_i_route.question(found, entries),
            "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None,
            "deadlines": [], "omnibus_changes": 0, "candidate_uses": result.get("candidate_uses", []),
            "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
        }
    route = annex_i_route.route(entry, nodes, entries, application, section="B" if in_b else None)
    if route is None:
        return result
    if in_b and not already_b:
        result = _as_section_b(result, machinery=entry == annex_i_route.MACHINERY_ENTRY)
    if route["section"] == "B" and len(found) > 1:
        route = {**route, "candidates": [{"point": e, "title": entries[e]} for e in found]}
    return {**result, "product_route": route}


@router.post("/api/forge/classify")
def classify_answer(request: ForgeClassifyRequest) -> JSONResponse:
    """The answer as it is sent. FastAPI would check a dict in a second turn of the worker thread, and that turn comes
    after all the checks already waiting: ten people asking at once would all get their answer at the very end."""
    return JSONResponse(forge_classify(request))


def forge_classify(request: ForgeClassifyRequest) -> dict[str, Any]:
    """The answer of the AI Act, unless it would be a green light for something that another law forbids."""
    answer = _answer_of_the_act(request)
    if (answer.get("verdict") or {}).get("label") in ("PROHIBITED", "HIGH-RISK"):
        return answer
    found = other_laws.found(f"{request.title or ''}\n{request.description}")
    if found is None:
        green = (answer.get("verdict") or {}).get("label") in ("MINIMAL", "TRANSPARENCY")
        # A question from the matcher's guess alone names one point of Annex III. The second look knows the bans too, such as collecting faces from the internet.
        guess = (answer.get("question") or {}).get("id") == "annex_iii_area" and not answer["candidate_uses"]
        return ((green or guess) and second_look(request, answer)) or answer
    if answer["status"] == "needs_input" and not found.private:
        return answer
    # A killer robot may be a weapon of an army, which the Act leaves out. That question comes first, and a "yes" ends there.
    if found.words.startswith("killer ") and ((answer.get("question") or {}).get("id") == "scope_exclusion" or request.answers.get("scope_exclusion", "none") != "none"):
        return answer
    # A killer robot may be a weapon of an army, which the Act leaves out. That question comes first, and a "yes" ends there.
    if found.words.startswith("killer ") and ((answer.get("question") or {}).get("id") == "scope_exclusion" or request.answers.get("scope_exclusion", "none") != "none"):
        return answer
    # The Act comes first. "Undress my classmates in their photos" is banned by Article 5(1)(ba), so it is not "no risk level"
    # while only the role is still open: the question about the role stays, and the ban is the answer to it.
    if (answer.get("question") or {}).get("id") == "role":
        as_deployer = _answer_of_the_act(request.model_copy(update={"role": "deployer"}))
        if (as_deployer.get("verdict") or {}).get("label") in ("PROHIBITED", "HIGH-RISK"):
            return answer
    if not found.private and "annex_iii_points" not in request.answers and (question := _school_or_work_question(answer, found)):
        return question
    return no_green_light(found, answer["system"])


def _answer_of_the_act(request: ForgeClassifyRequest) -> dict[str, Any]:
    # Imported lazily to avoid a circular import with api.index, which includes this router.
    from api.index import _screen_payload, legal_graph_snapshot
    from actpath.db import read_connection

    KEEP_FAILED_RUNS.set(False)
    database, _ = legal_graph_snapshot()
    # The app sends the title twice: on its own and as the first line of the description.
    title = (request.title or "").strip()
    text = request.description if request.description.lstrip().startswith(title) else f"{title}\n{request.description}"
    annex_act = request.answers.get("annex_i_act")
    if annex_act is not None:
        request = request.model_copy(update={"answers": {k: v for k, v in request.answers.items() if k != "annex_i_act"}})
    scope = request.answers.get("scope_exclusion")
    is_ai = request.answers.get("ai_system")
    is_real = request.answers.get("real_system")
    if scope is not None or is_ai is not None or is_real is not None:
        request = request.model_copy(update={"answers": {k: v for k, v in request.answers.items()
                                                         if k not in ("scope_exclusion", "ai_system", "real_system")}})
    role_hint = request.role or request.answers.get("role")
    title = (request.title or request.description.strip().split("\n")[0].split(".")[0])[:80] or "AI system"
    # The text says no AI is used: ask rather than classify it as AI, and never downgrade on the wording alone.
    if is_ai in ("no", False):
        return not_an_ai_system(title, role_hint)
    if is_real in ("no", False):
        return nothing_to_classify(title, role_hint)
    first_question = (NO_AI_QUESTION if is_ai is None and no_ai_signal(text)
                      else NOT_REAL_QUESTION if is_real is None and not_real_signal(text) else None)
    if first_question is not None:
        return {
            "status": "needs_input",
            "system": {"title": title, "role": role_hint, "annex_iii_points": [], "understood": []},
            "question": first_question,
            "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0,
            "candidate_uses": [], "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
        }
    if scope in SCOPE_EXCLUSIONS and not (SCOPE_EXCLUSIONS[scope].get("deployer_only") and role_hint == "provider"):
        return out_of_scope(scope, title, role_hint)
    signal = scope_signal(text, role_hint) if scope is None else None
    if signal:
        return {
            "status": "needs_input",
            "system": {"title": title, "role": role_hint, "annex_iii_points": [], "understood": []},
            "question": scope_question(signal),
            "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "omnibus_changes": 0,
            "candidate_uses": [], "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
        }
    read = mask_software_terms(mask_denied_practices(text))
    rule_facts = suggest_analysis_facts(read, database)
    rule_points = {str(code) for code in rule_facts.get("annex_iii_points") or []}
    facts = apply_intent_matcher(copy.deepcopy(rule_facts), read)
    payload, screen_facts = build_profile(request, facts, rule_points)

    missing = needs_one_more_fact(screen_facts)
    if missing is None and _annex_i_unconfirmed(payload, request, text):
        missing = ANNEX_I_QUESTION
    if missing is not None:
        return {
            "status": "needs_input",
            "system": {"title": payload.system_name, "role": payload.role,
                       "annex_iii_points": [{"point_code": c} for c in payload.annex_iii_points],
                       "understood": _understood(facts)},
            "question": _question(missing, facts),
            "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None, "deadlines": [], "omnibus_changes": 0,
            "candidate_uses": _candidate_uses(facts), "citations": [], "provenance": None,
            "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
        }

    screen = _screen_payload(payload, screen_facts, request.as_of).model_dump(mode="json")
    point_titles: dict[str, dict[str, str]] = {}
    if payload.annex_iii_points:
        with read_connection(database) as connection:
            rows = connection.execute(
                "MATCH (p:AnnexIIIPoint)-[:PART_OF]->(a:AnnexIIIArea) WHERE p.point_code IN $codes "
                "RETURN p.point_code AS code, p.title AS title, a.title AS area",
                {"codes": list(payload.annex_iii_points)},
            ).fetchall()
        for row in rows:
            item = dict(row)
            point_titles[str(item["code"])] = {"title": str(item["title"]), "area": str(item["area"] or "")}
    limit = None if request.all_duties else MAX_DUTIES
    result = deployer_exception(section_b(compact(screen, payload, facts, point_titles, limit), text, request.as_of), screen)
    if request.annex_i_route:
        routed = product_route(result, text, annex_act, payload, request.as_of, database)
        if routed.get("status") == "needs_input":
            return routed
        result = routed
    # Only regulated financial institutions with a high-risk system need these special notes.
    # Ask once; a negative or unsure answer leaves every ordinary duty unchanged.
    if (request.financial_sector_rules and payload.financial_sector is None and (result.get("verdict") or {}).get("label") == "HIGH-RISK"
            and result.get("duty_count") and financial_signal(text)):
        return {
            "status": "needs_input", "system": result["system"], "question": FINANCIAL_QUESTION,
            "verdict": None, "duties": [], "duty_count": 0, "duty_ids": [], "next_deadline": None,
            "deadlines": [], "omnibus_changes": 0, "candidate_uses": result["candidate_uses"],
            "citations": [], "provenance": None, "disclaimer": DISCLAIMER, "web_app_url": WEB_APP_URL,
        }
    guide = article_6_3_guide(result, payload)
    if guide is not None:
        with read_connection(database) as connection:
            rows = connection.execute(
                "MATCH (n:LegalNode) WHERE n.id IN $ids RETURN n.id AS id, n.title AS title, n.summary AS summary, "
                "n.article AS article, n.source_url AS url",
                {"ids": ARTICLE_6_3_NODES},
            ).fetchall()
        result["article_6_3"] = fill_article_6_3(guide, {str(dict(r)["id"]): dict(r) for r in rows})
    return result
