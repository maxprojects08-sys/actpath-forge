"""One-line tickets about products, services, money and the law, next to actpath/people_rules.py for people.

"Lift doors with an AI camera" is a safety function of a lift, "credit risk of B2B customers" is not about a natural person, and a
law firm that summarises rulings is no judicial authority. Each rule adds a reading, takes back one that the words rule out, or
names a use to ask about.

Legal basis (data/ai_act.json): Article 6(1) with Annex I (lifts, gas appliances, medical devices), Annex III 2 (road traffic),
3(b), 5(b) "creditworthiness of natural persons", 8(a) "by a judicial authority or on their behalf", Article 50(1) and (2).
"""

from __future__ import annotations

import re
from typing import Any

from actpath.people_rules import said

_GAP = r"[^.;!?\n]{0,60}?"

# --- products -------------------------------------------------------------------------------------------------------
_SAFETY_FUNCTIONS = (
    # Lifts (Directive 2014/33/EU): what the doors do when somebody is in the way.
    re.compile(rf"\b(?:lift|elevator)s? doors?\b{_GAP}\b(?:cameras?|detect\w*|spots?|see|sees|sens\w+|keeps?|stops?|re-?opens?|in the way)\b"),
    # Appliances burning gas (Regulation (EU) 2016/426): the control of the flame.
    re.compile(rf"\bgas (?:boiler|burner|heater|cooker|stove|oven)s?\b{_GAP}\b(?:burner control|controls? the (?:flame|burner)|shuts? (?:down|off)|carbon monoxide|co (?:goes|rises|level))\b"),
    re.compile(rf"\b(?:control|tun|regulat|adjust|steer)\w*\b{_GAP}\b(?:flame|burner)s?\b{_GAP}\bgas\b"),
    # Medical devices (Regulation (EU) 2017/745, rule 11): software that tells people what they suffer from.
    re.compile(r"\b(?:tell|tells|telling|say|says|inform|informs|advis\w+)\s+(?:the\s+|our\s+)?(?:patients?|people|users?|callers?|you|someone)\s+(?:what|which|if|whether)\b[^.;!?\n]{0,30}?\b(?:illness(?:es)?|diseases?|sickness|infections?|(?:medical )?conditions?|disorders?|ill|sick)\b"),
    re.compile(r"\bsymptom[- ]check\w*\b"),
    re.compile(r"\b(?:suggest|propos|recommend|predict|mak|giv|support|assist|help)\w*\b[^.;!?\n]{0,40}?\bdiagnos(?:is|es|ing|e)\b[^.;!?\n]{0,60}?\b(?:doctors?|physicians?|patients?|clinicians?|gps?|nurses?|hospitals?)\b"
               r"|\b(?:doctors?|physicians?|patients?|clinicians?|hospitals?)\b[^.;!?\n]{0,60}?\b(?:diagnos(?:is|es|ing|e))\b"),
)
# Road traffic (Annex III 2): traffic lights that a system times by itself.
_TRAFFIC_LIGHTS = re.compile(r"\b(?:adjust|optimi[sz]|manag|coordinat|tim|control|chang)\w*\b[^.;!?\n]{0,40}?\btraffic (?:lights?|signals?)\b|\btraffic (?:lights?|signals?)\b[^.;!?\n]{0,40}?\b(?:adjust|optimi[sz]|adapt|tim|controlled by|run by)\w*\b")

# --- money ----------------------------------------------------------------------------------------------------------
_COMPANIES = (r"(?:companies|businesses|business (?:customers?|clients?|partners?|borrowers?)|corporate (?:customers?|clients?|borrowers?)|b2b (?:customers?|clients?|buyers?)|smes?|firms"
              r"|suppliers?|vendors?|legal entities|wholesalers?|resellers?|distributors?)")
_COMPANY_CREDIT = re.compile(
    rf"\b(?:credit|default|insolvency|bankruptcy|loan|lending)\w*\b[^.;!?\n]{{0,30}}?\b(?:of|for|from|by|to)\s+(?:(?:our|the|small|new|all|other)\s+){{0,3}}{_COMPANIES}\b"
    rf"|\b{_COMPANIES}(?:'s|')?\s+(?:credit|default|insolvency)\b|\b(?:corporate|business|b2b|sme|trade) (?:credit|loans?|lending)\b")
_WHOLE_BOOK = re.compile(r"\b(?:across|of|in|for) (?:the|our|a) (?:\w+ ){0,2}(?:portfolio|loan book|mortgage book|pool)\b")
_A_PERSON = re.compile(
    r"\b(?:consumers?|people|persons?|individuals?|citizens?|households?|applicants?|applications?|borrowers?|sole traders?|self[- ]employed|freelancers?|founders?|guarantors?|owners?|famil(?:y|ies)|students?|employees?"
    r"|(?:private|retail) (?:customers?|clients?)|customers?|who)\b")
_B2B_CUSTOMER = re.compile(r"\b(?:business|corporate|b2b) (?:customers?|clients?)\b")
_TENANTS = re.compile(
    r"\b(?:scor|rank|rat(?:e|es|ing)|check|screen|vet|assess|evaluat|predict|choos|select)\w*\b[^.;!?\n]{0,40}?\b(?:tenants?|renters?|rental applicants?|flat applicants?)\b"
    r"|\b(?:tenant|renter|rental applicant)s? (?:scor|screen|rat|check|rank|select)\w*\b|\blikely\b[^.;!?\n]{0,20}?\bpay (?:the |their )?rent\b")
_CLOUD_TENANT = re.compile(r"\b(?:cloud|multi-?tenan\w*|saas|azure|microsoft|atlassian|jira|confluence|database|api|servers?|quotas?|login|sso|migrat\w*)\b")

# Article 5(1)(b): people talked into something because of their age, health or situation.
_TALKED_INTO = re.compile(
    r"\b(?:persuad|pressur|trick|push|convinc|manipulat|mislead|fool|lur)\w*\b[^.;!?\n]{0,30}?\b(?:old(?:er)?|elderly|senior|lonely|sick|disabled|poor|indebted|vulnerable|retired) "
    r"(?:people|persons?|customers?|clients?|citizens?|users?|men|women|patients?)\b[^.;!?\n]{0,60}?\b(?:(?:do not|don't|cannot|can't|never) (?:really )?(?:need|want|afford|understand)|useless|overpriced|without (?:noticing|understanding))\b")

# --- the law --------------------------------------------------------------------------------------------------------
_LAW_FIRM = re.compile(r"\b(?:law firms?|law offices?|lawyers?|attorneys?|solicitors?|barristers?|paralegals?|legal (?:team|department|counsel)|in-house counsel|our clients?)\b")
_JUDICIAL_USER = re.compile(r"\b(?:judges?|magistrates?|tribunals?|arbitrat\w*|judiciary|judicial|justice ministry|ministry of justice|dispute resolution|(?:for|by|in|used at) (?:the|a|our) courts?|court (?:staff|clerks?|registry))\b")

# Recital 61: work around the judgment, not the judgment itself.
_AROUND_THE_RULING = re.compile(r"\b(?:anonymi[sz]|pseudonymi[sz]|redact|transcri|translat|archiv)\w*\b")
_THE_RULING_ITSELF = re.compile(r"\b(?:propos|suggest|recommend|decid|draft|predict|interpret|research|appl(?:y|ies) the law|writ(?:e|es|ing))\w*\b")
# Point 5(c) names life and health insurance only.
_OTHER_INSURANCE = re.compile(r"\b(?:car|motor|vehicle|home|house|travel|pet|phone|contents|liability)[- ]insurance\b")
_LIFE_OR_HEALTH = re.compile(r"\b(?:life|health|medical|sickness|disability)\b")

# --- areas that are only named ----------------------------------------------------------------------------------------
_BY_VOICE = re.compile(r"\b(?:identif|recogni[sz])\w*\s+(?:the\s+|our\s+|all\s+)?(?:speakers?|callers?|people|persons?|customers?)\b[^.;!?\n]{0,20}?\b(?:by|from|through|via)\s+(?:their\s+|the\s+)?voices?\b")
_INTERVIEW_QUESTIONS = re.compile(r"\b(?:writ|draft|generat|suggest|creat|prepar|propos)\w*\b[^.;!?\n]{0,30}?\b(?:job )?interview questions\b")
_JUDGES_APPLICANTS = re.compile(r"\b(?:scor|rank|rat(?:e|es|ing)|evaluat|assess|screen|filter|sort|shortlist|select|reject|compar|judg)\w*\b")

# --- school, chat and media ----------------------------------------------------------------------------------------
_STRUGGLING = re.compile(r"\b(?:students?|pupils?|learners?|class(?:es)?|kids|student groups?)\b(?:\s+(?:are|is|who|that|which|may|might|will|have|has|groups?)){0,2}\s+(?:struggl\w*|fall(?:s|ing)? behind|needs? (?:extra |more )?help|at risk)\b")
_ASK_ANYTHING = re.compile(r"\b(?:users?|customers?|visitors?|people|employees|students?|patients?|anyone|everyone) (?:can|could|may) (?:ask|chat|talk)\b(?! (?:for|to (?:be|have|get|leave|delete))\b)")
_CHAT_IN = re.compile(r"\bchats? in (?:\d+|many|several|all|any|two|three|four|five|ten|different|multiple) languages?\b")
_AI_WORD = re.compile(r"\b(?:ai|chat ?gpt|gpt[\w.-]*|llms?|language model|chat ?bots?|bots?|assistant|copilot|claude|gemini)\b")
_MADE_PRESENTER = re.compile(r"\b(?:ai|synthetic|virtual|computer-generated) (?:(?:news|tv|video|weather|sports) ?)?(?:presenters?|anchors?|news ?readers?|avatars?|spokes(?:person|people|woman|man)|influencers?|actors?|actress(?:es)?|singers?|narrators?)\b")
_MADE_NEWSREADER = re.compile(r"\b(?:ai|synthetic|virtual|computer-generated) (?:(?:news|tv|weather) ?)(?:presenters?|anchors?|readers?)\b")
# A voice that reads a text aloud is made audio (Article 50(2)); nobody talks with it (Article 50(1)).
_READ_ALOUD = re.compile(r"\b(?:ai|synthetic|computer|artificial|cloned) voices?\b[^.;!?\n]{0,30}?\b(?:reads?|reading|narrat\w*|voice[- ]?overs?)\b|\b(?:ai|synthetic) (?:voice[- ]?overs?|narration)\b")
_TALKS_BACK = re.compile(r"\b(?:answer\w*|ask\w*|call(?:s|ers?)?|phones?|customers?|talk\w*|chat\w*|convers\w*|assistant|agent)\b")


def apply_everyday_rules(text: str, facts: dict[str, Any]) -> dict[str, list[str]]:
    """Adjust the facts read so far, in place, after apply_people_rules. Returns the words behind each new reading."""
    reasons: dict[str, list[str]] = {}
    confidence = facts["fact_confidence"]

    def note(key: str, words: re.Match[str]) -> None:
        reasons.setdefault(key, []).append(re.escape(words.group(0)))

    def drop(point: str) -> None:
        facts["annex_iii_points"] = [code for code in facts["annex_iii_points"] if code != point]
        confidence["annex_iii_points"].pop(point, None)
        facts["ruled_out"] = sorted({*facts.get("ruled_out", []), f"annex_iii:{point}"})

    def flag(name: str, words: re.Match[str] | None) -> None:
        if words and not facts[name]:
            facts[name] = True
            confidence[name] = 0.9
            note(name, words)

    for rule in _SAFETY_FUNCTIONS:
        flag("annex_i_product", said(rule, text))
    lights = said(_TRAFFIC_LIGHTS, text)
    if lights and "2" not in facts["annex_iii_points"]:
        facts["annex_iii_points"] = sorted({*facts["annex_iii_points"], "2"})
        confidence["annex_iii_points"]["2"] = 0.9
        note("Annex III 2", lights)

    exploits = "exploitation_of_vulnerability"
    talked_into = said(_TALKED_INTO, text)
    if talked_into and exploits not in facts["possible_prohibited_practices"]:
        facts["possible_prohibited_practices"] = [*facts["possible_prohibited_practices"], exploits]
        confidence["possible_prohibited_practices"][exploits] = 0.95
        note(f"Article 5: {exploits}", talked_into)

    # Creditworthiness of natural persons only: not of companies, and not of a whole loan book.
    nobody = not _A_PERSON.search(_B2B_CUSTOMER.sub(" ", text))
    if nobody and (_COMPANY_CREDIT.search(text) or _WHOLE_BOOK.search(text)):
        drop("5(b)")
    # Research for a judge or a court, not for the lawyers of one side.
    if _LAW_FIRM.search(text) and not _JUDICIAL_USER.search(text):
        drop("8(a)")
    if _AROUND_THE_RULING.search(text) and not _THE_RULING_ITSELF.search(text):
        drop("8(a)")
    if _OTHER_INSURANCE.search(text) and not _LIFE_OR_HEALTH.search(text):
        drop("5(c)")

    # Questions for an interview prepare the choice; the AI chooses nobody.
    if said(_INTERVIEW_QUESTIONS, text) and not said(_JUDGES_APPLICANTS, text):
        drop("4(a)")

    if not facts["annex_iii_points"] and not facts["possible_prohibited_practices"]:
        ask = [point for point, rule in (("5(b)", _TENANTS), ("3(b)", _STRUGGLING), ("1(a)", _BY_VOICE), ("4(a)", _INTERVIEW_QUESTIONS)) if said(rule, text)]
        if ask and not (ask == ["5(b)"] and _CLOUD_TENANT.search(text)):
            facts["area_to_confirm"] = sorted({*facts.get("area_to_confirm", []), *ask})

    flag("direct_human_interaction", said(_CHAT_IN, text) or (said(_ASK_ANYTHING, text) if _AI_WORD.search(text) else None))
    aloud = said(_READ_ALOUD, text)
    if aloud and not _TALKS_BACK.search(text):
        facts["direct_human_interaction"] = False
    flag("generates_synthetic_content", said(_MADE_PRESENTER, text) or aloud)
    flag("public_interest_text", said(_MADE_NEWSREADER, text))  # Article 50(4): a person who does not exist reads the news
    return reasons
