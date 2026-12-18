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
    14: (r"motorcycles?", r"mopeds?", r"quadricycles?", r"two- or three-wheel vehicles?"),
    15: (r"tractors?", r"agricultural vehicles?", r"forestry vehicles?"),
    16: (r"marine equipment", r"ships?", r"vessels?"),
    17: (r"rail(?:way)? systems?", r"railways?", r"(?:passenger|freight|high-speed) trains?", r"locomotives?", r"rolling stock"),
    18: (r"cars?", r"motor vehicles?", r"trucks?", r"lorr(?:y|ies)", r"buses", r"trailers?"),
    19: (r"emergency braking", r"lane[- ]keeping", r"driver assistance", r"\badas\b"),
    20: (r"drones?", r"unmanned aircraft", r"aircraft", r"aeroplanes?", r"airplanes?", r"helicopters?"),
    21: (r"machinery", r"machines?", r"industrial robots?", r"robot arms?", r"press brakes?", r"conveyors?"),
}
_PATTERNS = {entry: re.compile(r"\b(?:" + "|".join(words) + r")\b", re.IGNORECASE) for entry, words in _PRODUCT_WORDS.items()}
# A pressure vessel or a medical device "vessel" must not become a ship; in vitro devices are not entry 11.
_EXCLUSIONS = {
    16: re.compile(r"\b(?:pressure|blood) vessels?\b", re.IGNORECASE),
    11: re.compile(r"\bin vitro diagnostic medical devices?\b", re.IGNORECASE),
}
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
    found = []
    for entry, pattern in _PATTERNS.items():
        if entry not in entries or not pattern.search(text):
            continue
        exclusion = _EXCLUSIONS.get(entry)
        if exclusion and not pattern.search(exclusion.sub(" ", text)):
            continue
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
