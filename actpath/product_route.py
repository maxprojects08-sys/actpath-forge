"""Optional Article 6(1) detail. Both engines supply their own as-of dates and source nodes.

A product type is not evidence that Article 6(1)'s two tests are met. This guide
only runs *after* a high-risk Annex I result. Labels below are aids to navigation;
instrument numbers, quotations, links and dates come from the legal data.
"""

from __future__ import annotations

import re
from typing import Any

# Annex I, points 2–21 in the consolidation in data/ai_act.json. Point 1 was
# deleted; machinery is now point 21 in Section B, not an old Section A entry.
_PRODUCTS = {
    "2": ("Toys", r"toys?"),
    "3": ("Recreational craft", r"recreational craft|personal watercraft"),
    "4": ("Lifts", r"elevators?|lift safety|safety components? (?:of|for) lifts?"),
    "5": ("Equipment for explosive atmospheres", r"atex equipment|equipment for (?:potentially )?explosive atmospheres"),
    "6": ("Radio equipment", r"radio equipment"),
    "7": ("Pressure equipment", r"pressure equipment"),
    "8": ("Cableways", r"cableway installations?"),
    "9": ("Personal protective equipment", r"personal protective equipment"),
    "10": ("Gas appliances", r"gas appliances?|appliances? burning gaseous fuels"),
    "11": ("Medical devices", r"medical devices?|medical device software"),
    "12": ("In vitro diagnostics", r"in[ -]vitro diagnostic(?:s| medical devices?)?|ivdr"),
    "13": ("Civil aviation security", r"civil aviation security"),
    "14": ("Two- or three-wheel vehicles", r"motorcycles?|quadricycles?|(?:two|three)[ -]wheel(?:ed)? vehicles?"),
    "15": ("Farm and forestry vehicles", r"(?:agricultural|forestry|farm) (?:tractors?|vehicles?)"),
    "16": ("Marine equipment", r"marine equipment"),
    "17": ("Rail interoperability", r"railway systems?|rail interoperability|rolling stock|(?:high-speed|passenger|freight) trains?"),
    "18": ("Motor vehicle approval", r"cars?|motor vehicles?|trucks?|trailers?|buses"),
    "19": ("Motor vehicle safety", r"cars?|motor vehicles?|trucks?|trailers?|buses"),
    "20": ("Unmanned aircraft", r"unmanned aircraft"),
    "21": ("Machinery", r"machinery"),
}
# The amendments are not in Annex I point order. In particular 103 is
# agricultural vehicles, 104 motorcycles, and 108 concerns aviation, not cars.
_AMENDMENTS = {"13": 102, "14": 104, "15": 103, "16": 105, "17": 106, "18": 107, "19": 109, "20": 108}
_SECTIONS = ("text_art_2_par_2", "text_art_43_par_3", "text_art_11_par_2", "text_art_113")
_POINTS = {str(n): f"text_anx_i_point_{n - 1:03}" for n in range(2, 22)}
ROUTE_IDS = [*_POINTS.values(), *_SECTIONS, *(f"text_art_{a}" for a in _AMENDMENTS.values())]


def validate_selection(value: Any) -> None:
    if not isinstance(value, str) or value not in ("check", "unsure", *_PRODUCTS):
        raise ValueError("annex_i_act must be 'check', 'unsure' or one current Annex I point.")


def _candidates(text: str) -> list[str]:
    # Linked work can describe an entirely different product. Never let a
    # comment, an example or a negated comparison choose the applicable act.
    text = text.partition("\n\nContext from Teamwork Graph (")[0].lower()
    if re.search(r"\b(?:no|not|never|unlike|without|excluding|except|example|rather than|instead of)\b", text):
        return []
    # An IVD is also called a medical device; a toy car is not a motor vehicle.
    text = re.sub(r"in[ -]vitro diagnostic medical devices?\b", "in vitro diagnostic", text)
    text = re.sub(r"\btoy (?:cars?|trucks?|trains?|buses|motorcycles?)\b", "toy", text)
    return [point for point, (_, pattern) in _PRODUCTS.items() if re.search(rf"\b(?:{pattern})\b", text)]


def _instrument(node: dict[str, Any]) -> str:
    return node["verbatim_text"].partition(" of the European Parliament")[0]


def describe_route(nodes: dict[str, dict[str, Any]], effective_date: str | None,
                   text: str, selection: str) -> dict[str, Any]:
    """Format the applicable graph edition only. Never substitute a later quote."""
    validate_selection(selection)
    base = {"applies_from": effective_date}
    if not all(nodes.get(key, {}).get("verbatim_text") and nodes[key].get("source_url") for key in ROUTE_IDS):
        return {**base, "status": "unavailable"}
    if selection == "unsure":
        return {**base, "status": "unconfirmed"}
    candidates = _candidates(text)
    if selection != "check" and candidates and selection not in candidates:
        raise ValueError("The chosen Annex I point does not match the product. Check the description again.")
    if selection == "check" and len(candidates) != 1:
        choices = candidates or list(_PRODUCTS)
        options = [
            {"value": p, "label": f"{_PRODUCTS[p][0]}: {_instrument(nodes[_POINTS[p]])}",
             "facts": {"annex_i_act": p}}
            for p in choices
        ]
        options.append({"value": "unsure", "label": "Not sure or more than one", "facts": {"annex_i_act": "unsure"}})
        return {**base, "status": "needs_input", "question": {
            "id": "annex_i_act", "question": "Which Annex I law covers the product for this assessment?",
            "options": options,
        }}
    point = candidates[0] if selection == "check" else selection
    node = nodes[_POINTS[point]]
    section = re.search(r": Section ([AB])\.", node["title"])
    if not section or node["article"] != f"Annex I, point {point}":
        return {**base, "status": "unavailable"}
    law = _instrument(node)
    if section[1] == "A":
        sources = ["text_art_43_par_3", "text_art_11_par_2"]
    else:
        sources = ["text_art_2_par_2"]
        if point in _AMENDMENTS:
            amendment = f"text_art_{_AMENDMENTS[point]}"
            if law not in nodes[amendment]["title"]:
                return {**base, "status": "unavailable"}
            sources.append(amendment)
    return {
        **base, "status": "matched", "source": "text" if selection == "check" else "answer",
        "section": section[1], "point": point, "product": _PRODUCTS[point][0], "act": law,
        "url": node["source_url"], "date_url": nodes["text_art_113"]["source_url"],
        "quotes": [{"article": nodes[k]["article"], "text": nodes[k]["verbatim_text"],
                    "url": nodes[k]["source_url"]} for k in sources],
    }
