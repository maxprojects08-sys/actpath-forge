"""A second look at what a visitor of the web page typed, before it gets a green light.

Rules find the words they know. People also type "bins weak cvs before anyone in hr sees them", and no list of words is ever complete. So a short
sentence that would end without obligations is compared with thousands of labelled example sentences first: every word, pair of words and group of
letters counts for or against a serious use (data/second_look.json, built by scripts/build_second_look.py). When it looks like one, the person is
asked which use it is.

The comparison never decides anything. It has no verdict to give, only a question, and "None of these" keeps the answer as it was. The same
sentence always gets the same question, and nothing leaves the server.
"""

from __future__ import annotations

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Any

WEIGHTS_PATH = Path(__file__).resolve().parent.parent / "data" / "second_look.json"
MAX_WORDS = 40
# What the web page puts above the words of a visitor (OWN in forge/demo-page/tickets.js). Only those words get a second look: the title of a
# Jira ticket is written for colleagues, in the words of their trade, and one in ten would be asked about for nothing.
PAGE_TITLE = "AI tool\n\n"
OFFERED = 5
# A use is offered when it is at least half as similar as the best one: the right one is among them as often (98 %), with two options in place of five.
CLOSE = 0.5
# Pictures of naked people are offered only when the sentence speaks of it, so that "AI that drives by itself" is never asked about that.
_SEXUAL = {"art5:child_sexual_abuse_material_generation", "art5:nonconsensual_intimate_material"}
_SPEAKS_OF_IT = re.compile(r"nud|naked|undress|strip|cloth|sex|porn|erotic|intimate|lingerie|bikini|topless|explicit|abuse", re.IGNORECASE)
_WORD = re.compile(r"[^\W_]+(?:'[^\W_]+)?")
# Words that a sentence in Catalan, Spanish, French, Italian or German can hardly do without. The examples are mostly English, so in another
# language the comparison asks about one ordinary sentence in four. There the rules read alone, and without a finding the page gives no green
# light either: it says that it may have missed something.
_ANOTHER_LANGUAGE = re.compile(
    r"\b(?:que|una|unos|unas|unes|els?|les?|la(?! la\b)|los(?! angeles\b)|las(?! vegas\b)|dels?|de|en|para|amb|qui|quina|quins|quines|quien|quienes|como|esta|estan|meu|meva|meus|meves|ia|cada|segun|segons|cuando|quan|tots|todos|gent|gente"
    r"|une|dans|avec|pour(?! (?:the|a|my|some|hot|cold|water|wine|milk|coffee|tea)\b)|sont|ki|der|das|ein|eine[nmrs]?|und|nicht|wer|wenn|fur|mit|ist|sind|meine?|che|della|delle|degli|gli|il|di|sono|nel|nella)\b|\b(?:l|d|s|m|n|j|c|qu)'(?=[a-z])")


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower().replace("’", "'"))
    return "".join(c for c in text if not unicodedata.combining(c))


def in_another_language(text: str) -> bool:
    return bool(_ANOTHER_LANGUAGE.search(_plain(text)))


def features(text: str) -> dict[str, float]:
    """Words, pairs of words and groups of two to five letters, so that a misspelt word still counts."""
    words = _WORD.findall(_plain(text))[:60]
    letters: set[str] = set()
    whole: set[str] = set()
    for word in words:
        padded = f" {word} "
        for size in (2, 3, 4, 5):
            if len(padded) < size:
                break
            letters.update(padded[i:i + size] for i in range(len(padded) - size + 1))
    for i, word in enumerate(words):
        whole.add(f"_{word}")
        if i + 1 < len(words):
            whole.add(f"_{word}_{words[i + 1]}")
        if i + 2 < len(words):
            whole.add(f"_{word}_*_{words[i + 2]}")
    return {f: 1 / len(group) ** 0.5 for group in (letters, whole) if group for f in group}


@lru_cache(maxsize=1)
def _weights() -> dict[str, Any]:
    return json.loads(WEIGHTS_PATH.read_text(encoding="utf-8"))


def typed_text(text: str) -> str:
    """What the visitor wrote below the page's title, or nothing for a text that comes from anywhere else."""
    return text.removeprefix(PAGE_TITLE).strip() if text.startswith(PAGE_TITLE) else ""


def likely_uses(text: str) -> list[str]:
    """The uses to ask about, most similar first (category ids of actpath/intake_exemplars.json), or nothing when the sentence looks ordinary."""
    typed = typed_text(text)
    if not typed or len(typed.split()) > MAX_WORDS or in_another_language(typed):
        return []
    model = _weights()
    weights, uses = model["weights"], model["uses"]
    score, similar = float(model["bias"]), [0.0] * len(uses)
    for feature, value in features(typed).items():
        entry = weights.get(feature)
        if entry:
            score += value * entry[0]
            for i in range(1, len(entry), 2):
                similar[entry[i]] += value * entry[i + 1]
    if score < model["threshold"]:
        return []
    fitting = [i for i, use in enumerate(uses) if similar[i] > 0 and (use not in _SEXUAL or _SPEAKS_OF_IT.search(typed))]
    best = max((similar[i] for i in fitting), default=0.0)
    return [uses[i] for i in sorted(fitting, key=lambda i: -similar[i])[:OFFERED] if similar[i] >= CLOSE * best]
