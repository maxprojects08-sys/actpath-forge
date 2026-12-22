"""Annex I product route: which Union harmonisation act applies and how its conformity route works.

Article 6(1) high-risk results come from a product (or its safety component) covered by Annex I. This module adds
the product route on top of an existing verdict; it never adds or removes a duty. Every legal sentence it returns is
quoted from the legal graph (``data/ai_act.json`` nodes ``text_anx_i``, ``text_art_43_par_3``, ``text_art_11_par_2``,
``text_art_2_par_2``). The sector act is named only when the text names a product type that maps to exactly one
Annex I entry; otherwise the caller asks one question listing the candidates.
"""

from __future__ import annotations

import re
from typing import Any

ANNEX_I_NODE = "text_anx_i"
CONFORMITY_NODE = "text_art_43_par_3"
DOCUMENTATION_NODE = "text_art_11_par_2"
SECTION_B_NODE = "text_art_2_par_2"
ROUTE_NODE_IDS = [ANNEX_I_NODE, CONFORMITY_NODE, DOCUMENTATION_NODE, SECTION_B_NODE]
NONE_LISTED = "none"

# "van" is also the Dutch word for "of", so the singular needs an English word before it.
VANS = r"(?:delivery|cargo|camper|electric|passenger|our|a|the|each|every|this) van|(?:mini)?vans"
# Product words in plain language -> Annex I entry number (as numbered in the consolidated Annex I text).
# Entry 1 (Directive 2006/42/EC, machinery) is deleted from Section A in the consolidated text; the Machinery
# Regulation (EU) 2023/1230 is entry 21 in Section B.
_PRODUCT_WORDS: dict[int, tuple[str, ...]] = {
    2: (r"toys?", r"teddy(?: bears?)?", r"dolls?"),
    3: (r"recreational craft", r"personal watercraft", r"jet[- ]skis?"),
    4: (r"lifts? (?:car|controller|door|safety)", r"elevators?", r"safety components? for lifts"),
    5: (r"explosive atmospheres?", r"atex"),
    6: (r"radio equipment",),
    7: (r"pressure equipment", r"pressure vessels?", r"boilers?"),
    8: (r"cableways?", r"ski lifts?", r"chairlifts?", r"gondola lifts?"),
    9: (r"personal protective equipment", r"\bppe\b"),
    10: (r"gas appliances?", r"appliances? burning gaseous fuels", r"gas (?:boilers?|heaters?|cookers?)"),
    11: (r"medical devices?", r"\bmdr\b", r"pacemakers?", r"insulin pumps?", r"ventilators?", r"defibrillators?"),
    12: (r"in vitro diagnostic", r"\bivdr?\b"),
    13: (r"aviation security", r"airport security screening"),
    14: (r"motorcycles?", r"motorbikes?", r"mopeds?", r"quadricycles?", r"two- or three-wheel vehicles?"),
    15: (r"tractors?", r"agricultural vehicles?", r"forestry vehicles?"),
    16: (r"marine equipment", r"ships?", r"vessels?", r"ferr(?:y|ies)"),
    17: (r"rail(?:way)? systems?", r"railways?", r"(?:passenger|freight|high-speed) trains?", r"locomotives?", r"rolling stock"),
    18: (r"cars?", r"motor vehicles?", r"trucks?", r"lorr(?:y|ies)", r"bus(?:es)?", VANS, r"motor coach(?:es)?", r"(?:semi-)?trailers?"),
    19: (r"emergency braking", r"lane[- ]keeping", r"driver assistance", r"\badas\b"),
    20: (r"drones?", r"unmanned aircraft", r"aircraft", r"aeroplanes?", r"airplanes?", r"planes?", r"helicopters?"),
    21: (r"machinery", r"machines?", r"industrial robots?", r"robot(?:ic)? (?:arms?|cells?)", r"robots?", r"cobots?", r"press brakes?",
         r"(?:hydraulic|power) press(?:es)?", r"chainsaws?", r"(?:circular|table|band) ?saws?", r"conveyors?", r"cranes?",
         r"forklifts?", r"(?:lawn ?)?mowers?", r"combine harvesters?", r"escalators?"),
}
MACHINERY_ENTRY = 21
_PATTERNS = {entry: re.compile(r"\b(?:" + "|".join(words) + r")\b", re.IGNORECASE) for entry, words in _PRODUCT_WORDS.items()}
# In vitro diagnostic devices have their own act (entry 12), so they do not also count as entry 11.
_IN_VITRO = re.compile(r"\bin vitro diagnostic medical devices?\b", re.IGNORECASE)
# Everyday words that look like a Section B product: "machine learning", "the team ships it", "blood vessels", a sports
# coach, a film trailer, a message bus, the car of a lift. They are masked before the Section B words are read.
_AT_SEA = ("cargo container cruise merchant passenger fishing naval marine maritime autonomous unmanned crewless commercial "
           "ocean seagoing sea-going offshore inland surface").split()
_NOT_SECTION_B = re.compile("|".join((
    r"\b(?:virtual|state|vector|time|coffee) machines?\b",
    r"\bmachines?[- ](?:learning|learned|translat\w+|readable|generated|made|vision|intelligence|code|images?|ids?)\b",
    r"\b(?:film|movie|video|game|book|show) trailers?\b",
    r"\b(?:message|event|data|service|field|memory|serial|system|can) bus(?:es)?\b",
    r"\b(?:lift|elevator|cable) cars?\b",
    r"\b(?:control|data|management|back|image|focal|cutting) ?planes?\b",
)), re.IGNORECASE)
_SHIP = re.compile(r"(?:(?<![\w-])([\w-]+) )?\bships?\b(?!['\u2019])(?: ([\w-]+))?", re.IGNORECASE)
_VESSEL = re.compile(r"(?:(?<![\w-])([\w-]+) )?\bvessels?\b", re.IGNORECASE)
# "ship" is a product only as a noun: "a ship", "on ships", "ship navigation", not "we ship it" or "the team ships updates".
_SHIP_NOUN_BEFORE = {*_AT_SEA, "a", "the", "each", "every", "any", "of", "on", "for", "aboard", "board", "between", "in", "our", "large", "small"}
_SHIP_NOUN_AFTER = {"navigation", "collision", "engine", "engines", "steering", "crew", "crews", "operators", "captains", "traffic", "safety", "and", "or"}
_SHIP_OBJECT = {"the", "a", "an", "it", "its", "them", "this", "these", "update", "updates", "code", "feature", "features", "every", "with", "to"}
# Words of the road and the sea: near them "coaches" are vehicles and "ships" are vessels, wherever they stand in the sentence.
_ROAD = re.compile(r"\b(?:blind[- ]spots?|brak(?:es?|ing)|roads?|driv(?:er|ers|ing)|vehicles?|(?:mini)?bus(?:es)?|passengers?|motorways?|highways?|"
                   r"traffic|seat ?belts?|steering|collisions?|lanes?|parking|pedestrians?|type[- ]approv\w+)\b", re.IGNORECASE)
_SEA = re.compile(r"\b(?:seas?|ocean\w*|harbou?rs?|maritime|marine|nautical|naval|navigat\w+|collisions?|crews?|captains?|sailors?|seafarers?|"
                  r"sail\w*|cargo|berth\w*|shipyards?)\b", re.IGNORECASE)
_COACH = re.compile(r"(?<!motor )(?<!tour )(?<!passenger )\bcoach(?:es)?\b(?!['\u2019])", re.IGNORECASE)
_NOT_AT_SEA = re.compile(r"blood|vascular|arter(?:y|ies|ial)|vein|retina|stroke|lymph|tissue|tumou?r|patient|scan|pressure", re.IGNORECASE)


def mask_everyday_words(text: str) -> str:
    """The text without everyday phrases that only look like a Section B product."""
    at_sea = bool(_SEA.search(text))

    def ship(match: re.Match[str]) -> str:
        before, after = (match.group(1) or "").lower(), (match.group(2) or "").lower()
        noun = after in _SHIP_NOUN_AFTER or ((at_sea or before in _SHIP_NOUN_BEFORE) and after not in _SHIP_OBJECT)
        return match.group(0) if noun else " "

    def vessel(match: re.Match[str]) -> str:
        return match.group(0) if (match.group(1) or "").lower() in _AT_SEA or not _NOT_AT_SEA.search(text) else " "

    masked = _VESSEL.sub(vessel, _SHIP.sub(ship, _NOT_SECTION_B.sub(" ", text)))
    return masked if _ROAD.search(_NOT_SECTION_B.sub(" ", text)) else _COACH.sub(" ", masked)


# The act of these Section A products decides the route even when a vehicle, ship or aircraft is where the product is used.
_DECISIVE_SECTION_A = (2, 3, 4, 8, 9, 11, 12)
_VEHICLE_FUNCTION = re.compile(r"\b(?:type[- ]approv\w+|self-driving|autonomous driving|driver assistance|lane[- ](?:keeping|departure)|adaptive cruise control|anti-?lock brak\w+|emergency braking|autopilots?)\b", re.IGNORECASE)


def section_a_product(text: str) -> bool:
    """True when the text names a Section A product, such as a medical device used in an ambulance."""
    return not _VEHICLE_FUNCTION.search(text) and any(_PATTERNS[entry].search(text) for entry in _DECISIVE_SECTION_A)


# "Machine" alone is too weak to move a product to Section B: an MRI machine is a medical device.
_ONE_KIND_OF_MACHINE = re.compile(
    r"\b(?:industrial robots?|press brakes?|(?:hydraulic|power) press(?:es)?|chainsaws?|(?:circular|table|band) ?saws?|conveyors?|cranes?|forklifts?|"
    r"(?:lawn ?)?mowers?|combine harvesters?|(?:metal|punch|stamping|forging|printing) press(?:es)?|escalators?|(?:industrial|packaging|cutting|milling|welding|stamping|printing|sewing|woodworking) machines?|machine tools?"
    # The same machines in German, French, Spanish, Catalan and Italian.
    r"|(?:abkant|hydraulik|stanz)?pressen?|(?:kreis|band|ketten|tisch)?sägen?|stanzmaschinen?|förderb(?:and|änder)|gabelstapler|kr(?:an|äne)|werkzeugmaschinen?|presses? plieuses?|scies? (?:circulaires?|à ruban)?|tron[cç]onneuses?|convoyeurs?|chariots? élévateurs?|machines?-outils?"
    r"|prensas?|sierras? (?:circular(?:es)?|de cinta)?|cintas? transportadoras?|carretillas? elevadoras?|grúas?|motosierras?|premsa|premses|serres? (?:circulars?|de cinta)|motoserres?|cintes? transportador(?:a|es)|carretons? elevadors?|presse|seg(?:a|he) (?:circolar[ei]|a nastro)?|motoseg(?:a|he)|nastr[io] trasportator[ei]|carrell[io] elevator[ei])\b",
    re.IGNORECASE)
_ROBOT_OR_MACHINERY = re.compile(r"\b(?:machinery|robot(?:ic)? (?:arms?|cells?)|robots?|cobots?|roboter\w*|maschinen?|macchinar\w*|maquinaria|maquinària|máquinas?|màquin(?:a|es))\b", re.IGNORECASE)
# Products that keep their own Section A act although a machinery word is near: a toy crane, a lift, a gas appliance.
_OWN_SECTION_A_ACT = re.compile(
    r"\b(?:toys?|juguetes?|joguin\w*|jouets?|spielzeug\w*|medical devices?|elevators?|ascensor\w*|ascenseurs?|aufz[u\u00fc]g\w*|"
    r"(?:a|an|the|in|for|of|our|each|every|passenger|goods|home|building) lifts?|lift (?:cars?|cabins?|doors?|shafts?|controllers?|safety)|"
    r"pressure equipment|explosive atmospheres?|atex|protective equipment|gas appliances?|cableways?)\b", re.IGNORECASE)
# A robot can also be a medical device or a toy, so near these words it is not taken for machinery. The stems cover
# English, Spanish, Catalan, French and German.
_HEALTH_OR_CHILDREN = re.compile(
    r"\b(?:medic\w*|m[\u00e9\u00e8]di\w*|medizin\w*|clini\w*|cl[\u00ed\u00ec]ni\w*|klini\w*|health ?care|surg\w+|quir[u\u00fa]rg\w*|chirurg\w*|scalpel|skalpell|bistur\w+|"
    r"patient\w*|pa[ck]i[e\u00e8]nte?s?|hospital\w*|h[\u00f4o]pita\w*|krankenh\w*|nurs\w+|doctors?|physicians?|dent(?:al|ists?)|"
    r"diagn[o\u00f3\u00f2]\w*|implant\w*|prosth\w*|pr[o\u00f3\u00f2]tes\w*|proth\w*|rehab\w*|r[e\u00e9]+ducation|therap\w*|t[e\u00e8]rap\w*|"
    r"mri|x-?rays?|ultrasound|radiolog\w*|(?:ct|pet|brain|body) scan\w*|tumou?r\w*|cancer\w*|biops\w*|catheter\w*|endoscop\w*|"
    r"needles?|syringes?|injections?|wheelchairs?|hearing aids?|insulin|blood|stroke|"
    r"kids?|child(?:ren)?|toddlers?|infants?|babies|baby|playsets?|playrooms?|dolls?|teddy|ni[n\u00f1][oa]s?|nens?|nenes?|enfants?|kinder\w*)\b", re.IGNORECASE)


def vehicle_function(text: str) -> bool:
    """True when the text names a vehicle's function, such as emergency braking, and no product with its own Section A act, such as a lift."""
    return bool(_VEHICLE_FUNCTION.search(text)) and not _OWN_SECTION_A_ACT.search(text)


def machinery(text: str) -> bool:
    """True when the text names machinery (entry 21) and no product with its own Section A act or vehicle rules."""
    if _OWN_SECTION_A_ACT.search(text) or _VEHICLE_FUNCTION.search(text):
        return False
    return bool(_ONE_KIND_OF_MACHINE.search(text)) or bool(_ROBOT_OR_MACHINERY.search(text)) and not _HEALTH_OR_CHILDREN.search(text)


# Annex I entries are numbered 1-12 in Section A and 13-21 in Section B.
SECTION_A_MAX = 12


def section_of(entry: int) -> str:
    return "A" if entry <= SECTION_A_MAX else "B"


def annex_i_entries(annex_text: str) -> dict[int, str]:
    """Entry number -> legal act title, parsed from the verbatim Annex I text (OJ references left out)."""
    entries: dict[int, str] = {}
    for match in re.finditer(r"(?:(?<=\s)|^)(\d{1,2})\. ((?:Directive|Regulation)\b.*?)(?=;|\(OJ L|\s▼|$)", annex_text):
        number = int(match.group(1))
        title = re.sub(r"\s+", " ", match.group(2)).strip().rstrip(",;")
        entries.setdefault(number, title)
    return entries


def candidates(text: str, entries: dict[int, str]) -> list[int]:
    """Annex I entries whose product type the text names; only entries present in the legal text."""
    everyday_masked = mask_everyday_words(text)
    found = []
    for entry, pattern in _PATTERNS.items():
        read = everyday_masked if section_of(entry) == "B" else _IN_VITRO.sub(" ", text) if entry == 11 else text
        if entry in entries and pattern.search(read):
            found.append(entry)
    # The general-safety Regulation (EU) 2019/2144 (19) covers systems for the vehicles of entry 18; a car's
    # emergency braking names both, and both are Section B, so neither is dropped.
    return found


def _quote(node: dict[str, Any] | None) -> dict[str, str] | None:
    if not node or not node.get("verbatim_text") or not node.get("source_url"):
        return None
    return {"quote": str(node["verbatim_text"]).strip(), "source_node_id": str(node["id"]), "eurlex_url": str(node["source_url"])}


def question(options: list[int], entries: dict[int, str]) -> dict[str, Any]:
    listed = options or [entry for entry in sorted(entries) if section_of(entry) == "A"]
    return {
        "id": "annex_i_act",
        "question": "Which Union harmonisation act in Annex I covers the product this AI system is part of (or is a safety component of)?",
        "options": [
            *({"value": str(entry), "label": f"Annex I, Section {section_of(entry)}, point {entry}: {entries[entry]}",
               "facts": {"annex_i_act": str(entry)}} for entry in listed),
            {"value": NONE_LISTED, "label": "None of these, or not sure", "facts": {"annex_i_act": NONE_LISTED}},
        ],
    }


def route(entry: int | None, nodes: dict[str, dict[str, Any]], entries: dict[int, str],
          application: dict[str, Any] | None, section: str | None = None) -> dict[str, Any] | None:
    """The product route for one Annex I entry (or none named), with exact quotes; None if the graph lacks a source."""
    annex = nodes.get(ANNEX_I_NODE) or {}
    section = section or (section_of(entry) if entry else "A")
    act = ({"point": entry, "section": section, "title": entries[entry], "source_node_id": ANNEX_I_NODE,
            "eurlex_url": str(annex.get("source_url") or "")} if entry and entry in entries else None)
    if section == "B":
        scope = _quote(nodes.get(SECTION_B_NODE))
        if scope is None:
            return None
        return {"section": "B", "act": act, "scope": {"article": "Article 2(2)", **scope},
                "note": "Only the provisions named in Article 2(2) apply to this product. ActPath does not run an AI Act "
                        "conformity assessment for it: check the sector's type-approval or certification rules."}
    conformity, documentation = _quote(nodes.get(CONFORMITY_NODE)), _quote(nodes.get(DOCUMENTATION_NODE))
    if conformity is None or documentation is None:
        return None
    return {
        "section": "A", "act": act,
        "conformity": {"article": "Article 43(3)", **conformity,
                       "summary": "Follow the conformity assessment procedure of the product law; the AI Act high-risk "
                                  "requirements are checked as part of it."},
        "documentation": {"article": "Article 11(2)", **documentation,
                          "summary": "Draw up one single set of technical documentation for the product law and the AI Act."},
        "application_date": ({"date": application.get("effective_date"), "article": application.get("article"),
                              "source_node_id": application.get("id")} if application else None),
        **({} if act else {"note": "The text does not name a product type that maps to one Annex I act. Confirm which act applies."}),
    }
