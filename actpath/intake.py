"""Local-first, reviewable fact suggestions for the quick intake screen."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from actpath.extraction import SEXUAL_MATERIAL_RE, extract_with_optional_llm, suggest_from_description
from actpath.concepts import concepts_in
from actpath.intent_match import classify, facts_hint
from actpath.lookalikes import MADE_CATEGORIES, without_detected
from actpath.people_rules import feelings_only_told
from actpath.retrieval import DEFAULT_DATABASE, suggest_annex_iii_points
from actpath.question_engine import next_question

VECTOR_POINT_THRESHOLD = 0.72


def needs_one_more_fact(facts: dict[str, Any]) -> dict[str, str] | None:
    """Return the decisive unresolved fact instead of letting the UI guess it."""
    answered = set(facts.get("answered_questions", []))
    if facts.get("role_defaulted") or (facts.get("role_unclear") and "role" not in answered):
        return {
            "id": "role",
            "label": "Role",
            "question": "Did you build or provide the AI, or do you use an AI built by someone else?",
        }

    points = set(facts.get("annex_iii_points", []))
    limited_task = bool(facts.get("exception_task_codes"))
    if (
        points & {"4(a)", "4(b)"}
        and limited_task
        and facts.get("human_final_decision") is None
        and (facts.get("human_decision_unclear") or "human" in answered)
    ):
        return {
            "id": "human_final_decision",
            "label": "Final decision",
            "question": "Does a person make the final decision after reviewing the AI output?",
        }

    if facts.get("annex_iii_area_unclear") or facts.get("area_unclear"):
        return {
            "id": "annex_iii_area",
            "label": "Annex III area",
            "question": "Which Annex III activity does the system support?",
        }

    contradictory = facts.get("contradictory_facts")
    if contradictory:
        first = contradictory[0] if isinstance(contradictory, list) else contradictory
        if isinstance(first, dict):
            return {
                "id": str(first.get("id", "fact")),
                "label": str(first.get("label", "Conflicting fact")),
                "question": str(first.get("question", "Please confirm the conflicting fact.")),
            }
        return {"id": "fact", "label": "Conflicting fact", "question": str(first)}
    return None


def _suggest_local_analysis_facts(
    description: str,
    database: Path = DEFAULT_DATABASE,
    *,
    vector_threshold: float = VECTOR_POINT_THRESHOLD,
) -> dict[str, Any]:
    """Combine explicit keyword matches with only high-confidence local point matches."""
    facts = suggest_from_description(description)
    nearby = suggest_annex_iii_points(description, database, limit=3)
    keyword_points = set(facts.get("annex_iii_points", []))
    matched = set(keyword_points)
    matched.update(
        item["point_code"] for item in nearby
        if float(item.get("vector_score") or 0) >= vector_threshold
    )
    facts["annex_iii_points"] = sorted(matched)
    facts["nearby_annex_iii_points"] = nearby
    confidence = facts.setdefault("fact_confidence", {}).setdefault("annex_iii_points", {})
    reasons = facts.setdefault("fact_reasons", {})
    for point in matched:
        candidate = next((item for item in nearby if item["point_code"] == point), None)
        confidence.setdefault(point, 0.9 if point in keyword_points else float(candidate.get("vector_score") or 0) if candidate else 0.0)
        if candidate and f"Annex III {point}" not in reasons:
            reasons[f"Annex III {point}"] = (
                f"Closest local point suggestion (score {float(candidate.get('vector_score') or 0):.2f}); confirm this matches the intended use."
            )
    facts["human_decision_unclear"] = (
        bool(matched & {"4(a)", "4(b)"})
        and facts.get("human_final_decision") is None
    )
    facts["description"] = description
    open_question = next_question(facts, set())
    facts["open_questions"] = [open_question] if open_question else []
    return facts


def suggest_analysis_facts(
    description: str,
    database: Path = DEFAULT_DATABASE,
    *,
    use_llm: bool = False,
    llm_client: Any = None,
    vector_threshold: float = VECTOR_POINT_THRESHOLD,
) -> dict[str, Any]:
    """Use optional consented LLM suggestions, then retain local evidence and point matches."""
    facts = _suggest_local_analysis_facts(description, database, vector_threshold=vector_threshold)
    if not use_llm:
        return facts
    llm = extract_with_optional_llm(description, user_opted_in=True, client=llm_client)
    llm_points = set(llm.get("annex_iii_points", []))
    facts.update({key: value for key, value in llm.items() if key != "annex_iii_points"})
    facts["annex_iii_points"] = sorted(set(facts["annex_iii_points"]) | llm_points)
    facts["human_decision_unclear"] = (
        bool(set(facts["annex_iii_points"]) & {"4(a)", "4(b)"})
        and facts.get("human_final_decision") is None
    )
    return facts



# How the deterministic intent matcher (actpath.intent_match) joins the keyword rules in the intake.
MATCHER_SUGGEST = 0.5  # a matcher reading fills a gap the rules left only at or above this confidence
MATCHER_OVERRIDE = 0.7  # ... and adds a second reading next to weak rules only at or above this
MATCHER_PROHIBITED = 0.7  # an Article 5 practice from the matcher alone needs this (and its legal elements)
MATCHER_MINIMAL = 0.7  # an everyday reading from the matcher alone needs this
# ... or this when the text affirms no decision about people (10-fold CV: precision 0.886 in 0.5-0.7 then, about 0.89 at 0.7-0.8 before this rule)
MATCHER_MINIMAL_NO_DECISION = 0.5
SURE_RULE = 0.8  # rule readings at or above this are strong; the wizard pre-selects them
# A matcher reading's fact confidence is the precision the matcher measured in 10-fold cross-validation for its
# score band (python -m scripts.eval_intent_match, "precision_by_confidence"), so 0.7+ reads as sure as a rule.
MATCHER_PRECISION_BY_SCORE = ((0.9, 0.9863), (0.7, 0.942), (0.5, 0.7737), (0.3, 0.6412))


# The same, measured only on the Annex III readings whose area a rule topic of the same area corroborates (e.g. the
# "hiring" topic next to a 4(a) reading): 10-fold cross-validation over the exemplar bank, topics from the rules.
# Corroborated: a rule topic of the same area plus an affirmed action concept (ACTION_CONCEPTS), or a concept of the same
# area (AREA_CONCEPTS) plus an affirmed decision about people (PERSON_DECISION_CONCEPTS).
MATCHER_PRECISION_CORROBORATED = ((0.9, 0.987), (0.7, 0.962), (0.5, 0.816), (0.3, 0.702))
# Concepts (actpath.concepts) that say the system decides about, sorts or evaluates people. Read outside negated spans,
# so "it doesn't rank or filter anything" carries none.
# (ADMIT, GRADE, STREAM, PROMOTE and ALLOCATE are left out here: "admissions office", "points", "level", "rewards" and
# "schedule" name a context as often as a decision.)
PERSON_DECISION_CONCEPTS = frozenset((
    "DECISION_ABOUT_PERSON", "DENIAL", "SCREEN", "FIRE", "SCORE_PEOPLE", "PENALISE",
    "REVOKE", "PROFILE", "IDENTIFY", "WATCHLIST", "CONTROL", "LIE", "CHEAT", "PROCTOR"))
ACTION_CONCEPTS = PERSON_DECISION_CONCEPTS | frozenset((
    "ADMIT", "GRADE", "STREAM", "PROMOTE", "ALLOCATE", "MONITOR", "PREDICT", "INFER", "EMOTION", "PRICE", "VERIFY", "SECURITY_RISK", "PERSUADE", "EVIDENCE"))
AREA_CONCEPTS = {
    "1": frozenset(("FACE", "BIOMETRIC", "EMOTION", "WATCHLIST", "SENSITIVE")), "2": frozenset(("INFRASTRUCTURE",)),
    "3": frozenset(("STUDENT", "SCHOOL", "EXAM", "ADMIT", "GRADE", "STREAM", "PROCTOR", "CHEAT")),
    "4": frozenset(("JOB", "APPLICANT", "CV", "INTERVIEW", "WORKER", "EMPLOYER", "FIRE", "PROMOTE", "PRODUCTIVITY")),
    "5": frozenset(("CREDIT", "INSURANCE", "BENEFIT", "EMERGENCY")), "6": frozenset(("POLICE", "CRIME", "VICTIM", "EVIDENCE")),
    "7": frozenset(("MIGRANT", "BORDER")), "8": frozenset(("COURT", "LAW", "ELECTION"))}
_NEGATED_CLAUSE = re.compile(r"\b(no|not|never|without|nothing|doesn't|does not|don't|do not|isn't|is not|won't|cannot|can't|nor|doesnt|dont|isnt|wont|cant|didnt)\b")


def affirmed_concepts(description: str) -> set[str]:
    """Concepts of the text outside negated spans (from a negation word to the end of its clause)."""
    parts = re.split(r"[.;,!?()]|\bbut\b", description.casefold().replace("\u2019", "'"))
    kept = []
    for part in parts:
        negation = _NEGATED_CLAUSE.search(part)
        kept.append(part[:negation.start()] if negation else part)  # a negation covers the rest of its clause
    return set(concepts_in(" . ".join(kept)))
# Rule topics that name an Annex III area (the first character of the point code).
TOPIC_AREA = {
    "face_recognition": "1", "biometric_categorisation": "1", "emotion_detection": "1", "energy_grid": "2", "water_gas_network": "2",
    "traffic_control": "2", "exam_proctoring": "3", "admissions": "3", "grading": "3", "hiring": "4", "employee_monitoring": "4",
    "credit_scoring": "5", "insurance_pricing": "5", "benefits_eligibility": "5", "emergency_triage": "5", "predictive_policing": "6",
    "law_enforcement": "6", "border_control": "7", "justice": "8", "elections": "8"}


def matcher_precision(score: float, *, corroborated: bool = False) -> float:
    table = MATCHER_PRECISION_CORROBORATED if corroborated else MATCHER_PRECISION_BY_SCORE
    return next((precision for floor, precision in table if score >= floor), 0.0)
# Topics in or next to an area the Act regulates; any other topic is an everyday use, and then the matcher alone
# must be near-certain (MATCHER_EVERYDAY_TOPIC) to add a high-risk or prohibited reading.
REGULATED_TOPICS = frozenset((
    "gpai_training", "social_scoring", "manipulation", "biometric_categorisation", "emotion_detection", "face_recognition", "deepfake", "voice_cloning",
    "exam_proctoring", "admissions", "grading", "hiring", "employee_monitoring", "credit_scoring", "insurance_pricing", "benefits_eligibility",
    "emergency_triage", "medical_imaging", "medical_diagnosis", "predictive_policing", "border_control", "law_enforcement", "justice", "elections",
    "energy_grid", "water_gas_network", "traffic_control", "driving_assist", "machine_safety", "toys"))
MATCHER_EVERYDAY_TOPIC = 0.9
_FLAG_FACTS = ("annex_i_product", "direct_human_interaction", "generates_synthetic_content", "public_interest_text", "provides_gpai_model",
               "emotion_recognition", "biometric_categorisation")


# Words without which a reading of the matcher alone does not stand. A product, or the body it treats or protects (Annex I);
# a model that others can build on (Article 53, not "an LLM that sorts comments"); text that informs the public (Article 50(4)).
_PRODUCT_OR_BODY = re.compile(
    r"\b(?:medic\w*|patients?|doctors?|clinic\w*|hospitals?|diagnos\w*|disease\w*|illness\w*|symptom\w*|moles?|melanoma|cancer|tumou?rs?|patholog\w*|biops\w*|wounds?|rash\w*|pain|allerg\w*|pregnan\w*|glucose|therap\w*|treatments?|surg\w+|skin|scans?|x-?rays?|ecgs?|heart\w*|blood|lungs?|brain|eyes?|breath\w*|sleep|dos(?:e|es|age|ing)|insulin|"
    r"implants?|wearables?|health\w*|injur\w*|devices?|machin\w+|robots?|cobots?|press(?:es)?|blades?|saws?|motors?|engines?|valves?|boilers?|burners?|gas|pressure|lifts?|elevators?|escalators?|doors?|toys?|dolls?|teddy|"
    r"mowers?|lawnmowers?|forklifts?|cranes?|conveyors?|vehicles?|cars?|trucks?|vans?|bus(?:es)?|trains?|trams?|tractors?|drones?|aircraft|planes?|boats?|ships?|vessels?|bikes?|scooters?|brak\w+|lanes?|driver\w*|"
    r"helmets?|protective|safety|hardware|sensors?|appliances?|ovens?|heaters?|stoves?|equipment|"
    r"insulin\w*|diabet\w*|\w*krebs\w*|tumor\w*|tumeur\w*|fraktur\w*|fractur\w*|frattur\w*|röntgen\w*|radiograph\w*|radiograf\w*|krank\w*|kranken\w*|arzt\w*|ärzt\w*|maladie\w*|médecin\w*|càncer|cáncer|cancro|enfermedad\w*|malalti\w*|malatti\w*|metge\w*|médico\w*|"
    r"maschine\w*|säge\w*|presse\w*|roboter\w*|aufzug\w*|fahrzeug\w*|spielzeug\w*|máquina\w*|màquin\w*|macchin\w*|ascensor\w*|ascenseur\w*|coches?|cotxes?|voitures?|juguetes?|joguin\w*|jouets?|giocattol\w*)\b")
# Words that say someone makes or releases a general-purpose model. "Built on an LLM" does not.
_MODEL = r"(?:(?:large |small )?language|foundation|base|general[- ]purpose(?: multi-?modal| language| ai)?|multi-?modal|frontier|gpt[- ]style|(?:\d+|\w+)[- ](?:billion|trillion)[- ]parameter|\d+(?:\.\d+)?\s?(?:b|bn|billion))\s+(?:ai\s+|language\s+)?models?"
_OWN_MODEL = re.compile(
    rf"\b(?:(?:pre-?)?train\w*|releas\w*|publish\w*|provid\w*|offer\w*|develop\w*|build\w*|built (?:a|an|our(?: own)?|the)|sell\w*|licen[cs]\w*|market\w*|open[- ]?sourc\w*)\b[^.\n]{{0,40}}"
    rf"\b{_MODEL}\b|\b(?:pre-?)?train\w*\b[^.\n]{{0,30}}\b(?:llms?|chatgpt)\b"
    rf"|\bour (?:own |proprietary |new )+{_MODEL}\b|\bsovereign {_MODEL}\b|\b(?:build|train|develop|mak)\w*\s+(?:an?|our own)\s+(?:big|large|huge|massive|multilingual|multi-?modal)\s+(?:ai\s+)?models?\b|\b{_MODEL}\b[^.\n]{{0,20}}\b(?:is|are) (?:available|offered|sold|licen[cs]ed)\b|\bmake (?:a |an )?(?:ai )?models? like (?:chatgpt|gpt)\b"
    r"|\b(?:general[- ]purpose|foundation|gpai) (?:ai )?models? provider\b|\bprovider of (?:a |our |its )?(?:own )?(?:general[- ]purpose|foundation) (?:ai )?models?\b|\bflops?\b|\bopen[- ]weights?\b|\bgpai\b|\b(?:llms?|language models?)\b[^.\n]{0,30}\bfor (?:developers|many|any|others?|general)\b"
    r"|\b(?:llama|mistral|llms?|language models?)\b[^.\n]{0,30}\b(?:sell|offer|licen[cs]e|distribute|release)\w*\b", re.IGNORECASE)
# Article 5(1)(ba) and (bb): "explicit step-by-step pictures for children" names no sexual material.
_INTIMATE_MATTER = re.compile(rf"{SEXUAL_MATERIAL_RE}|\b(?:nud\w+|naked\w*|topless|porn\w*|csam|nsfw|undress\w*|strip\w*|cloth\w+|dress(?:es)?|intimate|erotic|adult|sex|abuse|deepfake\w*|deepnude\w*|x-?rated|lingerie|bikini)\b")
_INFORMS_THE_PUBLIC = re.compile(
    r"\b(?:news\w*|journalis\w*|press|public(?:ly)?|politic\w*|elections?|govern\w*|ministr\w*|councils?|cit(?:y|ies|izens?)|residents|readers?|audience|bulletins?|stories|story|reports?|reporting|"
    r"articles?|blogs?|magazines?|current (?:affairs|events)|weather|traffic|laws?|stock markets?|editorial|portal|media)\b")


# Annex III point 5(d) is about emergency calls, services and patients, in the languages the app reads. "Triage the support
# tickets by urgency" and "an emergency patch" are everyday work.
_EMERGENCY = re.compile(
    r"\bemerg[eè]nc\w*\b(?! (?:patch|hotfix|fix|release|change|maintenance|deploy|update|stop|button|access|support ticket))|\b(?:urgencias|urgences|urgències|notruf\w*|notaufnahme|notfall\w*|rettung\w*|pronto soccorso)\b|"
    r"\b(?:patients?|pacientes?|pacients?|patienten?|pazient[ei]|ambul\w+|krankenwagen|hospital\w*|h[oô]pita\w*|krankenhaus|ospedal\w*|medic\w*|m[eèé]di[ck]\w*|nurses?|doctors?|clinics?|paramedics?|"
    r"(?<![-\w])(?:999|911|112|061)(?! (?!calls|operators|dispatchers|centres|centers)\w+s\b)|dispatch\w*|fire (?:brigade|service|department|engine)s?|firefighters?|bomber\w*|pompiers?|feuerwehr|police|rescue|disasters?|injur\w*|casualt\w*|victims?|first aid|symptom\w*|sick|illness\w*|health\w*)\b")
# "Roll out new model to prod" names nothing that the model makes.
_MAKES_SOMETHING = re.compile(
    r"\b(?:generat|creat|writ|draft|compos|synthe|clon|dub|imitat|produc(?:e|es|ing)\b|render|paint|draw|sing|speak|narrat|summar|translat|rewrit|rephras|deep ?fake|turn|swap|chang|make|making)\w*|\b(?:voice|image|picture|photo|video|music|song|sound|audio|text|article|post|caption|avatar|speech|story|stories|poem|logo|illustration|art|content|copy|email|letter|report|chat)\w*"
    r"|\b(?:bild|stimme|erzeug|schreib|erstell|génér|voix|écri|rédig|crée|imagen|imágen|voz|escri|redact|crea|imatge|veu|immagin|voce|scriv|foto|vídeo)\w*")
# A watermark on pictures that exist is no synthetic content.
_PUTS_A_MARK = re.compile(r"^(?!.*\b(?:generat|creat|synthe|clon|deep ?fake)\w*).*\bwatermark", re.DOTALL)
# Point 8(b): people who vote in an election or a referendum. "Rank product ideas by votes" is no election.
_VOTING = re.compile(r"\b(?:elections?|electoral|electorate|voters?|voting|politic\w*|referendum\w*|ballots?|campaign\w*|part(?:y|ies)|democra\w*|wahl\w*|wähler\w*|élections?|électeurs?|elecci\w*|votantes?|votants?|elettor\w*|elezion\w*|persua\w*|vote for|how (?:they|people) vote)\b")
_MACHINE_METRIC = re.compile(r"\b(?:latency|uptime|cpu|gpu|memory|throughput|response times?|servers?|apis?|quer(?:y|ies)|builds?|pipelines?|databases?|page loads?|cache|logs?)\b")
_PEOPLE = re.compile(r"\b(?:employees?|staff|workers?|workforce|teams?|people|persons?|personnel|colleagues?|humans?|hr|engineers?|developers?|drivers?|riders?|couriers?|sales|reps?|members?|managers?|interns?|contractors?|freelancers?|everyone|who)\b")
_ABOUT_A_PERSON = re.compile(r"\b(?:who|whose|they|they'?ll|he|she|someone'?s|somebody'?s|person'?s|persons?|people|individual\w*|offenders?|suspects?|residents?|citizens?|criminals?|someone|somebody|m[ae]n|wom[ae]n|youths?|teenagers?|minors?|children|migrants?|"
                             r"re-?offend\w*|recidivis\w*|their|his|her|them|faces?|profil\w*)\b")


_LEARNING = re.compile(
    r"student|pupil|school|class|exam|essay|homework|course|teach|learn|universit|colleg|thes[ie]s|dissertation|assignment|test|quiz|certif|kid|child|education|academ|lectur|maths?|spelling|answer"
    r"|schüler|studier|prüf|klausur|aufs[aä]tz|noten|benot|élève|étudiant|copies|devoir|école|alumn|estudiant|deber|escuel|nota|treball|escol|deures|compit|studen|scuol|vot[oi]|verific", re.IGNORECASE)
_INSURANCE = re.compile(r"insur|underwrit|premium|actuar|cover(?:age)?\b|versicher|police\b|prämie|assur|souscri|mutuelle|segur|prima\b|pòlis|póliza|assegur|assicur|polizz", re.IGNORECASE)
_FOR_PEOPLE = re.compile(r"\b(?:so(?: that)?|help(?:s|ing)?|let(?:s|ting)?|warn(?:s|ing)?|tell(?:s|ing)?|show(?:s|ing)?|for) (?:the |our |all )?(?:people|residents|citizens|users|customers|tenants|them|they|everyone)\b")


# A bug report speaks of the behaviour of a button, of story points and of access denied: nothing that Article 5(1)(c) means.
_SOFTWARE_BEHAVES = re.compile(
    r"\b(?:expected|actual|current|desired|default|correct|wrong|observed|unexpected|intended|scroll\w*|button|ui|system|app|page|browser|client|server|api|retry|click|hover|tab|keyboard|focus|sort\w*|drag\w*)[- ](?:behaviou?rs?|results?)\b"
    r"|\bbehaviou?rs? (?:of|in|on) (?:(?:the|a|an|our|this|that) )?(?:\w+ ){0,2}?(?:buttons?|counters?|pages?|fields?|forms?|widgets?|boards?|apps?|lists?|menus?|filters?|editors?|api|endpoints?|charts?|dialogs?|components?|browsers?)\b"
    r"|\b(?:story|function|data|bullet|decimal|end|access|entry|mount|break|extension|restore|check)[- ]?points?\b|\b(?:access|permission|request|login) (?:is |was |gets? )?(?:denied|refused|blocked)\b(?! (?:to|for|from) )|\b(?:error|status|http) [45]\d\d\b")
_HOW_PEOPLE_LIVE = re.compile(
    r"\b(?:behav\w*|conduct|lifestyle|habits?|friends|neighbou?rs?|(?:social|private|personal) (?:life|media|scor\w*|credit|rating)|(?:citizen|civic|trust|reputation) (?:scor\w*|index|rating|points)|citizens?|honest\w*|complain\w*|trustworth\w*|reputation|loyal\w*|jaywalk\w*|litter\w*|fines?|online activity|who they"
    r"|li(?:fe|ves|ved|ving)|residents?|inhabitants?|tenants?|famil(?:y|ies)|households?|(?:public|social|state|city|municipal) (?:services?|housing|flats?|benefits?|support|transport)|housing|welfare|benefits)\b")
# The child of a page, an issue or a process is not a child.
_CHILD_OF_A_THING = re.compile(
    r"\bchild(?:ren)?(?:'s)? (?:issues?|tickets?|work ?items?|tasks?|pages?|epics?|nodes?|elements?|components?|process(?:es)?|threads?|themes?|keys?|windows?|tables?|rows?|objects?|items?|folders?|modules?|workflows?|jobs?|pipelines?|routes?|views?|widgets?"
    r"|layers?|branch(?:es)?|commits?|i?frames?|selectors?|props?)\b|\b(?:parent|first|last|nth|only|direct)(?: and | or |/|-| )child(?:ren)?\b"
    r"|\bchild(?:ren)?\b[^.;!?\n]{0,40}?\b(?:payloads?|(?:parent|message|job|task|event|work|render|payment) queues?|stack|arrays?|i?frames?|dom|props?|components?|nodes?|selectors?|parent (?:mounts?|unmounts?|node|component|issue|page|epic|process|element|window))\b")
_WEAK_PERSON = re.compile(
    r"\b(?:child(?:ren)?|kids?|teen\w*|toddlers?|minors?|pupils?|students?|elderly|old(?:er)? (?:people|persons?|men|women|customers?)|seniors|pensioners?|widow\w*|lonely|loneliness|vulnerab\w*|addict\w*|debts?|indebted|poor|poverty|depress\w*|dementia|sick|ill|disabled (?:people|persons?|users?|customers?))\b")


# "The child gets pushed by the AI to spend money, component by component" speaks of a child all the same.
_HARMS_SOMEBODY = re.compile(r"\b(?:spend\w*|money|dares?|dangerous|danger|sad|fears?|afraid)\b")


def _names_only_software(category: str, text: str) -> bool:
    """Whether the words that look like the practice belong to software: "push the child into the payload", "expected behaviour: ... access denied"."""
    looks, person = {"art5:social_scoring": (_SOFTWARE_BEHAVES, _HOW_PEOPLE_LIVE), "art5:exploitation_of_vulnerability": (_CHILD_OF_A_THING, _WEAK_PERSON)}.get(category, (None, None))
    return bool(looks and looks.search(text) and not person.search(looks.sub(" ", text)) and not _HARMS_SOMEBODY.search(text))


_EMOJI = re.compile(r"\b(?:emojis?|emoticons?|smileys?)\b")
_FACE_OR_VOICE = re.compile(r"\b(?:faces?|facial|voices?|cameras?|webcams?|cams?|videos?|audio|calls?|microphones?|expressions?)\b")


_CHEAP_OR_COPIED = re.compile(r"\bcheap\w*|\b(?:cop(?:y|ies|ying)) (?:my|the|all|our|\w+ )?(?:\w+ )?(?:files?|folders?|data|texts?|settings|pictures?|photos?|links?|styles?|instances?)\b")
_EXAM_ROOM = re.compile(r"\b(?:exam\w*|tests?|quiz\w*|cheat\w*|students?|pupils?|class(?:es|room\w*|mates?)?|teachers?|invigilat\w*|proctor\w*|plagiar\w*|essays?)\b")


def plausible_hint(category: str, hint: dict[str, Any], text: str) -> dict[str, Any]:
    """What a flag that only the matcher reads may set: nothing or less when the text lacks the words the flag needs."""
    if category == "annex_i" and not _PRODUCT_OR_BODY.search(re.sub(r"\bmachine[- ]learning\b", "ml", text)):
        return {}
    if category == "gpai" and not _OWN_MODEL.search(text):
        return {}
    if category in ("art5:emotion_workplace_or_school", "annex_iii:1(c)") and (feelings_only_told(text) or (_EMOJI.search(text) and not _FACE_OR_VOICE.search(text))):
        return {}  # "mood is not analysed", "they tap a smiley, no camera", "replies with a smile emoji"
    if category == "annex_iii:3(d)" and _CHEAP_OR_COPIED.search(text) and not _EXAM_ROOM.search(text):
        return {}  # "find me cheap flights" and "copies files" are no cheating
    if category == "annex_iii:3(b)" and not _LEARNING.search(text):
        return {}  # "marks overdue tickets as urgent"
    if category == "annex_iii:5(c)" and not _INSURANCE.search(text):
        return {}  # "summarise our policy documents"
    if category == "annex_iii:5(d)" and not _EMERGENCY.search(text):
        return {}
    if category == "annex_iii:4(b)" and _MACHINE_METRIC.search(text) and not _PEOPLE.search(text):
        return {}
    if category == "annex_iii:8(b)" and not _VOTING.search(text):
        return {}
    if hint.get("generates_synthetic_content") and (_PUTS_A_MARK.search(text) or not _MAKES_SOMETHING.search(text)):
        return {}
    if category in ("art5:nonconsensual_intimate_material", "art5:child_sexual_abuse_material_generation") and not _INTIMATE_MATTER.search(text):
        return {}
    if _names_only_software(category, text):
        return {}
    if category == "art5:predictive_crime_risk" and not _ABOUT_A_PERSON.search(_FOR_PEOPLE.sub(" ", text)):
        return {}  # Article 5(1)(d) is about the risk that a person offends, not about where crime happens
    if category == "art50:public_text" and not _INFORMS_THE_PUBLIC.search(text):
        return {key: value for key, value in hint.items() if key != "public_interest_text"}
    return hint


# The matcher compares a text with one-sentence examples. On a longer work item its best match is often noise, so there the
# text itself must name the area, people and a decision about them, or the elements of the practice.
MATCHER_MAX_WORDS = 60
MATCHER_LONG_TEXT = 0.6
_AREA_WORDS = {area: re.compile(rf"\b(?:{words})\b") for area, words in {
    "1": r"biometric\w*|facial|face recognition|faces|fingerprints?|iris|voice ?prints?",
    "2": r"critical infrastructure|road traffic|power grid|electricity|water supply|gas supply|drinking water|tunnels?",
    "3": r"students?|pupils?|schools?|universit\w+|teachers?|exams?|admissions?|education\w*",
    "4": r"employees?|staff|workforce|job applicants?|applicants|recruit\w*|hiring|couriers?|promotions?",
    "5(a)": r"welfare|social (?:security|assistance|support|benefits?|housing)|state support|unemploy\w+|allowances|public (?:agency|authority|assistance)|local authorit\w+|councils?|grants?",
    "5(b)": r"credit ?worth\w*|credit scor\w*|loans?|borrowers?|mortgages?",
    "5(c)": r"(?:life|health) insur\w+",
    "5(d)": r"emergency (?:calls?|services?|situations?|patients?|dispatch\w*|room|department)|ambulances?|first responders?|fire brigade",
    "6": r"police|law enforcement|crimes?|criminals?|suspects?|victims?|offenders?",
    "7": r"migra(?:nts?|tion)|asylum|borders?|visas?|refugees?",
    "8": r"judges?|courts?|judicial|tribunals?|elections?|voters?",
}.items()}
_DECIDES = re.compile(
    r"\b(?:scor|rank|assess|evaluat|decid|decision|determin|prioriti[sz]|select|assign|allocat|eligib|reject|refus|predict|flag|classif|triag|grad(?:e|ing)|profil|identif|compar|recogni[sz])\w*")
_PRACTICE_WORDS = {
    "social_scoring": re.compile(r"\b(?:scor\w*|rank\w*|rat(?:es?|ed|ing)|points|(?:a|the same|one) number)\b"),
    "manipulation_or_deception": re.compile(
        r"\b(?:manipulat|persua|nudg|trick|deceiv|mislead|convinc)\w*\b[^.\n]{0,60}\b(?:people|users?|customers?|players?|persons?|them|children|citizens?|voters?|patients?)\b|\b(?:subliminal\w*|depressed|lonely|addict(?:s|ion|ed)?)\b"),
    "exploitation_of_vulnerability": re.compile(r"\b(?:child(?:ren)?(?:['\u2019]s)?|kids|elderly|older people|disabilit\w+|disabled people|vulnerabilit(?:y|ies) of|addict(?:s|ion|ed)?|depressed|lonely|poverty|in debt)\b"),
    "predictive_crime_risk": re.compile(r"\b(?:crimes?|criminals?|offen[cd]\w*|police|terroris\w*)\b"),
}


_IN_CONVERSATION = re.compile(r"\bchat(?:bots?|[- ]bots?|[- ]?knop|[- ]?funktion)\b|\bconversational (?:agent|ai|assistant)|\b(?:virtual|virtuele|virtuell\w*|virtuale) (?:\w+ )?assist\w+|\bin gesprek\b|\bim gespräch\b")


def _long_text_says_so(category: str, text: str) -> bool:
    """Whether a long text itself holds what the matcher read into it: the area and a decision about people, or the practice."""
    if category.startswith("annex_iii:"):
        point = category[10:]
        area = _AREA_WORDS.get(point) or _AREA_WORDS.get(point[0])
        return bool(area and area.search(text) and _DECIDES.search(text) and _ABOUT_A_PERSON.search(text))
    if category.startswith("art5:"):
        words = _PRACTICE_WORDS.get(category[5:])
        return bool(words and words.search(text) and _ABOUT_A_PERSON.search(text))
    if category == "art50:chatbot":
        return bool(_IN_CONVERSATION.search(text))
    return False  # a product, a general-purpose model or another Article 50 duty is for the rules to read


# Words of a title that name no use of AI: "New AI feature", "Task for the team", "Q3 improvement".
_TITLE_FILLER = frozenset(
    "a about ai an and as at by can for from in into is it its my new next no of on or our out please some that the their this to up us use using via we will with your "
    "add adding allow app application backlog board bug build change changes create demo description discovery draft enable epic explore feature features first follow followup goal idea ideas implement "
    "implementation improve improved improvement improvements initiative investigate issue item kickoff launch meeting ml monday mvp notes overview part phase pilot plan poc product project proposal prototype "
    "q1 q2 q3 q4 question release request requirement requirements roadmap rollout setup solution spike sprint start step story subtask summary system task tasks team teams test testing thing ticket todo tool "
    "tools tuesday update updates user v1 v2 v3 version wednesday week work".split())


def _names_a_use(title: str) -> bool:
    return any(word not in _TITLE_FILLER and not word.isdigit() for word in re.findall(r"[^\W_]+", title.lower()))


def _stands(reading: dict[str, Any], text: str) -> bool:
    """A regulated reading that is close enough, and whose text holds the words it needs (see plausible_hint)."""
    category = str(reading.get("category") or "minimal")
    return (category != "minimal" and float(reading.get("confidence") or 0.0) >= MATCHER_SUGGEST
            and bool(plausible_hint(category, {"public_interest_text": True}, text.lower())))


def _closest(description: str) -> dict[str, Any]:
    """The matcher's reading of a work item. The text below the title is read first and by itself, so "New AI feature" above
    a sentence never moves the match. "Rank job applicants" above an empty, vague or long text still counts."""
    title, _, body = (part.strip() for part in description.strip().partition("\n"))
    if not body or not title:
        body, title = title or body, ""
    if title and not _names_a_use(title):
        title = ""
    if len(re.findall(r"\w+", body)) > MATCHER_MAX_WORDS:
        reading = classify(title) if title else {}  # a use named by the title, only as a question
        if str(reading.get("category")).startswith("annex_iii:") and _stands(reading, title) and _long_text_says_so(str(reading["category"]), description.lower()):
            return reading
        reading = classify(description)
        sure = float(reading.get("confidence") or 0.0) >= MATCHER_LONG_TEXT and _stands(reading, description)
        return reading if sure and _long_text_says_so(str(reading["category"]), description.lower()) else {"category": None, "abstained": True}
    reading = classify(body)
    if not title:
        return reading
    named = classify(title)
    standing = [r for r, part in ((reading, body), (named, title)) if _stands(r, part)]
    if standing:  # the body first, but a regulated use named by the title goes before a chat or a text to publish
        return min(standing, key=lambda r: str(r["category"]).startswith("art50"))
    whole = classify(f"{title}\n{body}")
    return whole if whole.get("category") in (None, "minimal") or float(whole.get("confidence") or 0.0) >= MATCHER_OVERRIDE else reading


def apply_intent_matcher(facts: dict[str, Any], description: str) -> dict[str, Any]:
    """The matcher's reading (see _match), then the uses to ask about when the words name an area and not what the AI decides."""
    if facts.get("provides_gpai_model") and len(re.findall(r"\w+", description)) > MATCHER_MAX_WORDS and not _OWN_MODEL.search(description):
        facts["provides_gpai_model"] = False  # a long text that only mentions a foundation model
    facts = _match(facts, description)
    confidence = (facts.get("fact_confidence") or {}).get("annex_iii_points", {})
    settled = any(float(confidence.get(point, 0.9)) >= SURE_RULE for point in facts.get("annex_iii_points") or [])
    if not settled and not facts.get("possible_prohibited_practices"):
        for point in facts.get("area_to_confirm") or []:
            facts["annex_iii_points"] = sorted({*(facts.get("annex_iii_points") or []), point})
            facts.setdefault("fact_confidence", {}).setdefault("annex_iii_points", {})[point] = SURE_RULE  # asked, not assumed: no rule read it
            facts.setdefault("fact_reasons", {})[f"Annex III {point}"] = "The text names this area but not what the AI decides"
    return facts


def _match(facts: dict[str, Any], description: str) -> dict[str, Any]:
    """Add the intent matcher's reading where the rules found nothing, never against strong rules.

    The rules stay first. The matcher fills a gap (no use, practice or flag found; a topic alone is a gap) at
    confidence >= MATCHER_SUGGEST, offers its own Annex III reading next to different rule readings at >= MATCHER_OVERRIDE,
    and never sets an Article 5 practice below MATCHER_PROHIBITED (the matcher's own legal-element gate also applies).
    Its suggestion carries the precision measured for its score band, so the wizard confirms it only when that is high, and the
    reason names the closest exemplar. The person still confirms every reading.
    """
    result = _closest(description)
    if str(result.get("category")) in MADE_CATEGORIES and (made := without_detected(description)) != description:
        result = _closest(made)  # fake or intimate material that is only detected or removed is not made by the system
    category, confidence = result.get("category"), float(result.get("confidence") or 0.0)
    candidates = result.get("candidates") or []
    exemplar = str(candidates[0].get("matched_exemplar") or "") if candidates and category == candidates[0].get("category") else ""
    note: dict[str, Any] = {"category": category, "confidence": round(confidence, 3), "abstained": bool(result.get("abstained")),
                            "fallback_from_prohibited": bool(result.get("fallback_from_prohibited")), "matched_exemplar": exemplar,
                            "used": False, "reason": "",
                            # Up to three readings for a "Did you mean A, B or C?" pick when nothing is sure (a later matcher
                            # may return them as result["choices"]; else the ranked candidates are used).
                            "choices": [{"category": str(item.get("category")), "label": str(item.get("label") or ""),
                                         "confidence": round(float(item.get("score") or item.get("confidence") or 0.0), 3),
                                         "matched_exemplar": str(item.get("matched_exemplar") or "")}
                                        for item in (result.get("choices") or candidates)[:3] if item.get("category")]}
    facts["intent_match"] = note
    if not category:
        return facts
    if category in (facts.get("ruled_out") or []):
        note["reason"] = "The words of the text rule this reading out."
        return facts
    points = list(facts.get("annex_iii_points") or [])
    confidence_by_point = facts.setdefault("fact_confidence", {}).setdefault("annex_iii_points", {})
    practices = list(facts.get("possible_prohibited_practices") or [])
    strong_points = [point for point in points if float(confidence_by_point.get(point, 0.9)) >= SURE_RULE]
    rule_signal = bool(strong_points or practices or any(facts.get(flag) is True for flag in _FLAG_FACTS))
    reason = f"Similar to: {exemplar}" if exemplar else "Similar to the matcher's examples for this use"
    topic_ids = [str(topic.get("id")) for topic in facts.get("topics") or []]
    # Only everyday topics (none in or next to a regulated area): then the matcher alone must be near-certain.
    # An everyday topic next to the reading: the matcher must be near-certain, unless the text affirms a decision about people.
    concepts = affirmed_concepts(description)
    everyday_topic = any(topic not in REGULATED_TOPICS for topic in topic_ids) and not concepts & PERSON_DECISION_CONCEPTS
    if everyday_topic and category.startswith(("annex_iii:", "art5:")) and confidence < MATCHER_EVERYDAY_TOPIC:
        note["reason"] = "An everyday topic was read in the text; the matcher's reading was not strong enough to add."
        return facts
    hint = plausible_hint(category, facts_hint(category), description.lower())
    if not hint and category != "minimal":
        note["reason"] = "The text has none of the words this reading needs."
        return facts

    def use(kind: str) -> None:
        note.update(used=True, reason=reason, applied=kind)

    if category == "minimal":
        floor = MATCHER_MINIMAL if concepts & PERSON_DECISION_CONCEPTS else MATCHER_MINIMAL_NO_DECISION
        if not rule_signal and not points and not facts.get("topics") and confidence >= floor:
            facts["topics"] = [{"id": "everyday_tool", "label": "An everyday tool that does not decide about people", "phrase": ""}]
            use("topic")
        return facts
    if "annex_iii_points" in hint:
        point = hint["annex_iii_points"][0]
        if point in points:
            note["agrees_with_rules"] = True
            return facts
        # A gap (no use or practice, or only a topic or flag): fill it at MATCHER_SUGGEST. A different use than the rules: offer the
        # matcher's reading too at MATCHER_OVERRIDE, or at MATCHER_SUGGEST when the text corroborates its area (the person picks
        # in the wizard); rule readings are never removed.
        # An Article 50, GPAI or Annex I flag is no competing use: it can come with an Annex III use.
        use_signal = bool(strong_points or practices)
        corroborated = ((any(TOPIC_AREA.get(topic) == point[0] for topic in topic_ids) and bool(concepts & ACTION_CONCEPTS))
                        or (bool(concepts & AREA_CONCEPTS.get(point[0], frozenset())) and bool(concepts & PERSON_DECISION_CONCEPTS)))
        override = MATCHER_SUGGEST if corroborated else MATCHER_OVERRIDE
        if (not use_signal and confidence >= MATCHER_SUGGEST) or (not practices and confidence >= override):
            facts["annex_iii_points"] = sorted(set(points) | {point})
            confidence_by_point[point] = matcher_precision(confidence, corroborated=corroborated)
            facts.setdefault("fact_reasons", {})[f"Annex III {point}"] = reason
            facts["human_decision_unclear"] = bool(set(facts["annex_iii_points"]) & {"4(a)", "4(b)"}) and facts.get("human_final_decision") is None
            use("annex_iii")
        return facts
    if "possible_prohibited_practices" in hint:
        practice = hint["possible_prohibited_practices"][0]
        if practice in practices:
            note["agrees_with_rules"] = True
        elif (not rule_signal or practice == "social_scoring" and not practices and set(strong_points) <= {"5(a)"}) and confidence >= MATCHER_PROHIBITED:
            facts["possible_prohibited_practices"] = practices + [practice]
            facts["fact_confidence"].setdefault("possible_prohibited_practices", {})[practice] = matcher_precision(confidence)
            facts.setdefault("fact_reasons", {})[f"Article 5: {practice}"] = reason
            use("art5")
        return facts
    if not rule_signal and confidence >= MATCHER_SUGGEST:
        for key, value in hint.items():
            facts[key] = value
            facts.setdefault("fact_reasons", {})[key] = reason
        use("flag")
    elif all(facts.get(key) == value for key, value in hint.items()):
        note["agrees_with_rules"] = True
    return facts
