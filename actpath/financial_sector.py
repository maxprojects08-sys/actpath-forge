"""Financial-sector annotations, sourced from the canonical AI Act legal text.

These are conditions for fulfilling existing duties, not new duties or risk exceptions.
The caller must supply a confirmed financial-sector answer; a text match only asks.
"""

from __future__ import annotations

import re
from typing import Any, Literal


FinancialSector = Literal["regulated_direct", "regulated_other", "no", "unsure"]
REGULATED = {"regulated_direct", "regulated_other"}
FINANCIAL_QUESTION = {
    "id": "financial_sector",
    "question": "Is your organisation a financial institution subject to internal-governance requirements under Union financial services law, and is this AI system directly connected to those financial services?",
    "options": [
        {"value": "regulated_direct", "label": "Yes — regulated institution, directly connected to those financial services", "facts": {"financial_sector": "regulated_direct"}},
        {"value": "regulated_other", "label": "Yes — regulated institution, but not directly connected or unsure about the connection", "facts": {"financial_sector": "regulated_other"}},
        {"value": "no", "label": "No — the organisation is not such a regulated financial institution", "facts": {"financial_sector": "no"}},
        {"value": "unsure", "label": "Not sure — do not assume the financial-sector rules", "facts": {"financial_sector": "unsure"}},
    ],
}

_FINANCIAL_SIGNAL = re.compile(
    r"\b(?:banks?|banking|credit institutions?|insurers?|insurance (?:firms?|compan(?:y|ies)|undertakings?)|"
    r"investment firms?|financial institutions?|regulated by (?:the )?(?:ECB|EBA|EIOPA|national (?:financial )?supervisor))\b",
    re.IGNORECASE,
)


def financial_signal(text: str) -> bool:
    """An invitation to ask, never evidence that a specific organisation is regulated."""
    if not _FINANCIAL_SIGNAL.search(text):
        return False
    # A vendor saying its customers are banks is not itself describing a bank.
    # Still ask if the text separately identifies the organisation as regulated.
    other = re.search(r"\b(?:for|to|used by|that)\s+(?:the\s+)?(?:banks?|insurers?|credit institutions?|investment firms?)\b", text, re.I)
    own = re.search(r"\b(?:our|we are (?:a|an)|as (?:a|an))\s+(?:banks?|insurers?|financial institutions?|credit institutions?|investment firms?)\b|\bregulated by\b", text, re.I)
    return not other or bool(own)


# id -> (citation label, source node, plain explanation, where the exact legal text starts and ends in that node).
# Article 26(5), 26(6) and 72(4) paragraph nodes omit the last subparagraph in the source;
# read the relevant complete paragraph(s) from their full article nodes instead.
_DUTY_RULES = {
    "provider_quality_management": (
        "Article 17(4)", "text_art_17_par_4",
        "Meet the quality management system duty through internal governance under financial services law, except Article 17(1)(g), (h) and (i), which still apply; take Article 40 harmonised standards into account.",
        None, None,
    ),
    "provider_documentation_retention": (
        "Article 18(3)", "text_art_18_par_3",
        "Keep the technical documentation as part of the documentation under the relevant Union financial services law.",
        None, None,
    ),
    "provider_logs_retention": (
        "Article 19(2)", "text_art_19_par_2",
        "Keep automatically generated high-risk AI system logs as part of the documentation under the relevant financial services law.",
        None, None,
    ),
    "deployer_monitoring_and_notice": (
        "Article 26(5)", "text_art_26",
        "Meet the monitoring obligation through internal governance arrangements, processes and mechanisms under the relevant financial services law. The other risk, suspension and serious-incident notification obligations remain.",
        "For deployers that are financial institutions subject to requirements regarding their internal governance",
        " 6. Deployers of high-risk AI systems",
    ),
    "deployer_log_retention": (
        "Article 26(6)", "text_art_26",
        "Keep these logs as part of the documentation under the relevant Union financial services law.",
        "Deployers that are financial institutions subject to requirements regarding their internal governance",
        " 7. Before putting into service or using a high-risk AI system",
    ),
    "provider_post_market_monitoring": (
        "Article 72(4)", "text_art_72",
        "For Annex III point 5 systems, you may integrate the required post-market monitoring elements, as appropriate, into a system and plan you already have under financial services law, provided that this achieves an equivalent level of protection.",
        "4. For high-risk AI systems covered by the Union harmonisation legislation listed in Section A of Annex I",
        None,
    ),
}
_AUTHORITY_RULE = (
    "Article 74(6)", "text_art_74_par_6",
    "The relevant national authority responsible for financial supervision is the market surveillance authority for this directly connected use. Check whether the Member State has designated another authority under Article 74(7).",
    None, None,
)
_AUTHORITY_EXCEPTION = "text_art_74_par_7"
FINANCIAL_NODE_IDS = sorted({rule[1] for rule in (*_DUTY_RULES.values(), _AUTHORITY_RULE)} | {_AUTHORITY_EXCEPTION})


def _note(rule: tuple[str, str, str, str | None, str | None], nodes: dict[str, dict[str, Any]]) -> dict[str, str] | None:
    article, node_id, summary, start, end = rule
    node = nodes.get(node_id) or {}
    text = str(node.get("verbatim_text") or "")
    url = node.get("source_url")
    if not text or not url:
        return None
    if start:
        offset = text.find(start)
        if offset < 0:
            return None
        text = text[offset:]
        if end:
            stop = text.find(end)
            if stop < 0:
                return None
            text = text[:stop]
        elif "The first subparagraph of this paragraph shall also apply" not in text:
            # Paragraph 4 is the final paragraph of Article 72. Its second subparagraph
            # extends the first one to financial institutions' Annex III point 5 systems.
            return None
    return {"article": article, "summary": summary, "quote": text.strip(),
            "source_node_id": node_id, "eurlex_url": str(url)}


def duty_note(duty_id: str, sector: FinancialSector | None, high_financial_point: bool,
              nodes: dict[str, dict[str, Any]]) -> dict[str, str] | None:
    if sector not in REGULATED or duty_id not in _DUTY_RULES:
        return None
    if duty_id == "provider_post_market_monitoring" and not high_financial_point:
        return None
    return _note(_DUTY_RULES[duty_id], nodes)


def market_authority(sector: FinancialSector | None, high_risk: bool,
                     nodes: dict[str, dict[str, Any]]) -> dict[str, str] | None:
    if sector != "regulated_direct" or not high_risk:
        return None
    rule, exception = _note(_AUTHORITY_RULE, nodes), nodes.get(_AUTHORITY_EXCEPTION) or {}
    if not rule or not exception.get("verbatim_text") or not exception.get("source_url"):
        return None
    return {**rule, "exception_article": "Article 74(7)", "exception_quote": str(exception["verbatim_text"]),
            "exception_url": str(exception["source_url"])}
