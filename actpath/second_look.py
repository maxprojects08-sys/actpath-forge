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
# Plain sentences that people type to try the page and that the comparison takes for ordinary, because its examples say the same in other words.
# Up to two words may stand between the verb and the people, but not "for" or "to": "finds jobs for refugees" does not look for refugees.
_FINDS = (r"\b(?:(?:scan|track|trace|tracing|follow|find|detect|identif|recogni[sz]|spot|catch|locat)\w*|(?:look|search|hunt)\w*\s+for)"
          r"(?:\s+(?!for\b|to\b|that\b)[\w'-]+){0,2}\s+")
_ASKED_ANYWAY: tuple[tuple[re.Pattern[str], tuple[str, ...]], ...] = tuple((re.compile(pattern, re.IGNORECASE), uses) for pattern, uses in (
    (r"\b(?:scan|check|match|compar|recogni[sz]|identif|detect)\w*(?:\s+(?!watch|clock|rock|smiley|documents?\b)[\w'-]+){0,3}\s+faces?\b", ("annex_iii:1(a)", "annex_iii:7(d)", "art5:real_time_remote_biometric")),
    (_FINDS + r"(?:(?:illegal|undocumented)\s+)?(?:(?:im)?migrants?|refugees?|asylum[- ]seekers?)\b", ("annex_iii:7(d)", "annex_iii:7(b)")),
    (_FINDS + r"(?:criminals?|suspects?|fugitives?|terrorists?|thie(?:f|ves)|shoplifters?|burglars?|robbers?|gang members)\b",
     ("annex_iii:1(a)", "annex_iii:6(e)", "annex_iii:6(d)", "art5:real_time_remote_biometric")),
    (r"\b(?:track|follow)\w*(?:\s+(?!how\b|up\b|that\b|which\b|parcels?\b|packages?\b)[\w'-]+){0,2}\s+(?:people|persons?|pedestrians|passers-?by|everyone|everybody|citizens)\b(?!['’]|\s+(?:back|counts?|numbers?)\b)", ("annex_iii:1(a)", "annex_iii:4(b)", "art5:real_time_remote_biometric")),
    (r"\b(?:detect|spot|catch|reveal|sens)\w*(?:\s+[\w'-]+){0,2}\s+(?:lies|lying|liars?)\b(?!\s+(?:on|in|down|under|around)\b)|\b(?:if|whether|when|who)\s+(?:[\w'-]+\s+){0,2}(?:is|are|was|were)\s+(?:lying|telling the truth)\b(?!\s+(?:on|in|down|under|around)\b)",
     ("annex_iii:6(b)", "annex_iii:7(a)", "annex_iii:4(a)")),
    (r"\b(?:monitor|watch|spy|supervis|track|follow)\w*(?:\s+(?!up\b|for\b)[\w'-]+){0,2}\s+(?:students?|pupils|schoolchildren|classrooms?)\b(?!['’]|\s+(?:temperature|air|energy|loans?|housing|accommodation|grow))", ("annex_iii:3(d)", "annex_iii:3(b)", "art5:emotion_workplace_or_school")),
    (r"\b(?:pick|choos|select|decid|rank|scor|screen|reject)\w*(?:\s+[\w'-]+){0,2}\s+(?:tenants?|renters?)\b|\bwho\s+(?:gets?|rents?|can rent)\s+(?:the|a|an|my|our)\s+(?:flat|apartment|house|home|room)\b",
     ("annex_iii:5(b)", "annex_iii:5(a)")),
    (r"\b(?:writ|mak|creat|target|generat|send)\w*(?:\s+[\w'-]+){0,2}\s+(?:political|election|electoral)\s+(?:ads?|adverts?|advertising|messages|posts|speeches|propaganda)\b",
     ("annex_iii:8(b)", "art5:manipulation_or_deception")),
))
# Thieves in a board game and suspects in a novel are nobody's life.
_ONLY_A_STORY = re.compile(r"\b(?:games?|gaming|monopoly|among us|novels?|stories|story|tales?|movies?|cartoons?|simulation)\b|\bin (?:a|the|my) film\b", re.IGNORECASE)
_WORD = re.compile(r"[^\W_]+(?:'[^\W_]+)?")
# Words that a sentence in Catalan, Spanish, French, Italian or German can hardly do without. The examples are mostly English, so in another
# language a sentence has to look much more like a serious use before it gets the question. Otherwise one ordinary sentence in four would.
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
    if not typed or len(typed.split()) > MAX_WORDS:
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
    if score < model["threshold_in_another_language" if in_another_language(typed) else "threshold"]:
        return [] if _ONLY_A_STORY.search(typed) else next((list(asked) for pattern, asked in _ASKED_ANYWAY if pattern.search(typed)), [])
    fitting = [i for i, use in enumerate(uses) if similar[i] > 0 and (use not in _SEXUAL or _SPEAKS_OF_IT.search(typed))]
    best = max((similar[i] for i in fitting), default=0.0)
    return [uses[i] for i in sorted(fitting, key=lambda i: -similar[i])[:OFFERED] if similar[i] >= CLOSE * best]
