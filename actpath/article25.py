"""Conservative Article 25(1) value-chain prompts, not automatic role inference.

The phrases are only cues to ask. Confirmation must cover the statutory high-risk,
already-marketed/in-service and (where applicable) modification conditions.
"""
from __future__ import annotations

import re
from typing import Any

QUESTION_ID = "article_25_trigger"
QUESTION = (
    "Article 25(1) may make a deployer the provider of a high-risk AI system. "
    "Which of these conditions have you confirmed for this system?"
)
CUES = {
    "a": (
        r"\brebrand(?:ed|ing|s)?\b|\bwhite[- ]labell?(?:ed|ing|s)?\b|\bunder (?:our|my|its) (?:own )?(?:brand|name|trademark)\b"
        r"|\b(?:put|puts|place|placed) (?:our|my|its) (?:own )?(?:name|trademark) on\b"
        r"|\b(?:unter (?:unserer|unserem|eigener|eigenem) (?:eigenen )?(?:marke|namen)|umetikettier\w*|eigenmarke)\b"
        r"|\b(?:marca blanca|bajo nuestra (?:propia )?marca|con nuestra (?:propia )?marca|remarcar|renombramos)\b"
        r"|\b(?:marque blanche|sous notre (?:propre )?marque|sous notre (?:propre )?nom|rebaptis\w*)\b"
        r"|\b(?:marca blanca|sota la nostra (?:pròpia )?marca|amb la nostra (?:pròpia )?marca|reanomen\w*)\b"
    ),
    "b": (
        r"\b(?:fine[- ]?tun(?:e|es|ed|ing)|retrain(?:ed|ing|s)?|substantial(?:ly)? modif\w*)\b"
        r"|\b(?:wesentliche (?:änderung|veränderung)|wesentlich (?:verändert|ändern|modifiz\w*)|nachtrainier\w*|feinabstimm\w*)\b"
        r"|\b(?:modifica(?:ción|ciones) sustancial\w*|modific(?:amos|ado|ar) sustancialmente|reentren\w*|ajuste fino)\b"
        r"|\b(?:modification substantielle|modifi\w* substantiellement|réentrain\w*|réentraîn\w*|ajustement fin)\b"
        r"|\b(?:modificació substancial|modifiqu\w* substancialment|reentren\w*|ajust fi)\b"
    ),
    "c": (
        r"\brepurpos(?:e|es|ed|ing)\b|\bchang(?:e|es|ed|ing) (?:the |its )?intended purpose\b"
        r"|\b(?:zweckänderung|umwidm\w*|zweckbestimmung (?:ändern|geändert)|änder\w* (?:die |der )?zweckbestimmung)\b"
        r"|\b(?:cambi\w* (?:su |la )?finalidad prevista|cambio de finalidad|reconvert\w*|reutiliz\w* para (?:contratación|selección de personal))\b"
        r"|\b(?:chang\w* (?:la |sa )?destination prévue|modifi\w* (?:la |sa )?finalité|réaffect\w*|reconvert\w*)\b"
        r"|\b(?:canvi\w* (?:la |seva )?finalitat prevista|canvi de finalitat|reconvert\w*|reutilitz\w* per (?:contractació|selecció de personal))\b"
    ),
}

# Read the cues in sentence order so a negative can govern a short list.
_CUE = re.compile("|".join(f"(?P<{point}>{pattern})" for point, pattern in CUES.items()))

# A local negation before a cue is not evidence that the act occurred. These
# deliberately narrow patterns do not infer a trigger from mere model use.
_NEGATION = re.compile(
    r"\b(?:no|not|never|without|don't|doesn't|didn't|cannot|can't|nicht|kein\w*|ohne|"
    r"nunca|sin|jamais|sans|pas|ne|n'|mai|sense|neither|nor|ni|weder)\b"
    r"(?!\s+(?:only|just|nur|solo|sólo|solamente|només|solament|seulement)\b)(?:\W+\w+){0,3}\W*$",
    re.IGNORECASE,
)
_POST_NEGATION = re.compile(r"^\W*(?:nicht|pas|jamais)\b(?!\s+(?:nur|seulement)\b)", re.IGNORECASE)
# "Not only X" affirms X ("nicht nur", "no solo", "ne ... pas seulement").
_NOT_ONLY_AFTER = re.compile(r"^\W*(?:nicht nur|pas seulement|pas uniquement)\b", re.IGNORECASE)
# Carry a denial only through a list connector, never a new subject ("we
# retrain") or a contrast. German "noch" alone can also mean "still".
_LIST_JOIN = re.compile(
    r"\s*(?:(?:it|them|(?:this|that|the|our) (?:system|model|tool))\s*)?"
    r"(?:,\s*(?:and|or)?|and|or|/)\s*"
)
_WEDER_JOIN = re.compile(r"\s*(?:vor\s+)?noch\s+(?:eine?\s+)?")

LABELS = {
    "a": "Yes — we put our name or trademark on an already marketed/in-service high-risk system (Article 25(1)(a))",
    "b": "Yes — we substantially modified an already marketed/in-service high-risk system and it remains high-risk (Article 25(1)(b))",
    "c": "Yes — we changed the intended purpose of an already marketed/in-service non-high-risk system so it becomes high-risk (Article 25(1)(c))",
    "none": "No — I cannot confirm any of those conditions",
}


def article25_signals(description: str) -> list[str]:
    """Return possible statutory point codes, never a conclusion about the role."""
    text = description.casefold().replace("’", "'")
    found: set[str] = set()
    for clause in re.split(r"[.;!?\n]|\b(?:but|aber|pero|mais|però)\b", text):
        previous_end = 0
        denied = False
        for cue in _CUE.finditer(clause):
            gap = clause[previous_end:cue.start()]
            denied = not _NOT_ONLY_AFTER.match(clause[cue.end():]) and bool(
                _NEGATION.search(gap.rsplit(",", 1)[-1])
                or _POST_NEGATION.match(clause[cue.end():].split(",", 1)[0])
                or (denied and _LIST_JOIN.fullmatch(gap))
                or (denied and _WEDER_JOIN.fullmatch(gap) and re.search(r"\bweder\b", clause[:previous_end]))
            )
            previous_end = cue.end()
            if not denied and cue.lastgroup:
                found.add(cue.lastgroup)
    return sorted(found)


def article25_options(signals: list[str], *, wizard: bool = False) -> list[dict[str, Any]]:
    """One explicit fact is enough; negative/uncertain never changes the role."""
    options = []
    for value in [*sorted(set(signals) & {"a", "b", "c"}), "none"]:
        facts = {QUESTION_ID: value}
        if wizard and value != "none":
            facts["role"] = "provider"
        options.append({"id" if wizard else "value": value, "label": LABELS[value], "facts": facts})
    return options


def role_after_article25(role: str | None, confirmation: str | None) -> str | None:
    """Shared role input to both legal engines, only for a confirmed condition."""
    return "provider" if role == "deployer" and confirmation in ("a", "b", "c") else role
