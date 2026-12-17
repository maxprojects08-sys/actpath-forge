"""Financial-sector annotations, never exemptions or a change to the risk tier.

Relate and the reference engine select the high-risk duties independently. Both
use this formatter for the same graph edition's verbatim legal text.
"""

from __future__ import annotations

import re
from typing import Any, Literal

FinancialSector = Literal["regulated_direct", "regulated_other", "no", "unsure"]
REGULATED = ("regulated_direct", "regulated_other")
FINANCIAL_SIGNAL = re.compile(
    r"\b(?:banks?|banking|credit institutions?|insurers?|insurance (?:companies|company)|investment firms?|"
    r"financial institutions?|(?:regulated|supervised) by (?:the )?(?:ECB|EBA|EIOPA|national supervisor))\b",
    re.IGNORECASE,
)
FINANCIAL_QUESTION = {
    "id": "financial_sector",
    "question": (
        "Is your organisation a financial institution subject to internal governance, arrangement or process "
        "requirements under EU financial services law? If yes, is this AI directly connected to providing those services?"
    ),
    "options": [
        {"value": value, "label": label, "facts": {"financial_sector": value}}
        for value, label in (
            ("no", "No"),
            ("regulated_direct", "Yes, directly connected"),
            ("regulated_other", "Yes, no direct connection confirmed"),
            ("unsure", "Not sure"),
        )
    ],
}

# Paragraph nodes for Articles 26(5) and 72(4) stop at their first subparagraph.
# Read the additional finance subparagraph from the full article in each case.
_DUTIES = {
    "provider_quality_management": (
        17, 4, "EU financial services governance can meet the quality management requirement. Take Article 40 standards into account. "
        "Article 17(1)(g), (h) and (i) still apply separately: risk management, post-market monitoring and incident reporting.",
    ),
    "provider_documentation_retention": (
        18, 3, "Keep technical documentation with your records under EU financial services law.",
    ),
    "provider_logs_retention": (
        19, 2, "Keep automatically generated logs with your financial services records.",
    ),
    "deployer_monitoring_and_notice": (
        26, 5, "Complying with financial services governance rules meets the monitoring obligation only. "
        "This does not replace notification or suspension duties.",
    ),
    "provider_post_market_monitoring": (
        72, 4, "For Annex III point 5, you may integrate monitoring into an existing system and plan "
        "if the conditions in Article 72(4) are met, including equivalent protection.",
    ),
}
POINT_FIVE = {"5(a)", "5(b)", "5(c)", "5(d)"}
SOURCE_IDS = [f"text_art_{a}_par_{p}" for a, p, _ in _DUTIES.values()] + [
    "text_art_26", "text_art_72", "text_art_74_par_6", "text_art_74_par_7",
]


def _official_paragraph(article: int, paragraph: int) -> str:
    # These excerpts are unchanged from the Official Journal, whose paragraph
    # anchors also work for historical audits. The consolidated XHTML has only
    # article anchors, not the graph's synthetic #art_N.par_M identifiers.
    return f"https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1689#{article:03}.{paragraph:03}"


def duty_note(duty_id: str, point_five: bool, sources: dict[str, Any]) -> dict[str, str] | None:
    if duty_id not in _DUTIES or (duty_id == "provider_post_market_monitoring" and not point_five):
        return None
    article, paragraph, summary = _DUTIES[duty_id]
    node = sources[f"text_art_{article}_par_{paragraph}"]
    quote = node["verbatim_text"]
    if article in (26, 72):
        # Only the last subparagraph of 26(5) is specific to financial institutions;
        # include both the conditions and the point 5 extension for 72(4).
        full = sources[f"text_art_{article}"]["verbatim_text"]
        start = full.index(quote) + len(quote)
        quote = (full[start:full.index(" 6. Deployers", start)].strip() if article == 26
                 else full[full.index(quote):].strip())
    if not quote or "financial institutions" not in quote or not node["source_url"]:
        raise ValueError(f"Missing financial-sector text for Article {article}({paragraph}).")
    return {"article": node["article"], "summary": summary, "quote": quote, "eurlex_url": _official_paragraph(article, paragraph)}


def financial_supervisor(sources: dict[str, Any]) -> dict[str, str]:
    rule, exception = sources["text_art_74_par_6"], sources["text_art_74_par_7"]
    return {
        "article": rule["article"], "quote": rule["verbatim_text"], "eurlex_url": _official_paragraph(74, 6),
        "summary": "The market surveillance authority is normally your national financial supervisor. "
                   "Check whether your Member State has designated another authority under Article 74(7).",
        "exception_article": exception["article"], "exception_quote": exception["verbatim_text"],
        "exception_url": _official_paragraph(74, 7),
    }
