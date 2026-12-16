"""Explicit circumstances that qualify the Article 50 transparency duties."""

from __future__ import annotations

import re
from typing import Literal

Article50Fact = Literal[
    "obvious_ai_interaction",
    "authorised_criminal_offence_use",
    "criminal_detection_prevention_or_investigation",
    "third_party_safeguards",
    "in_accordance_with_union_law",
    "public_offence_reporting",
    "evidently_artistic_deepfake",
    "nonpublic_text",
]

# Verbatim sentence from text_art_50_par_4 in data/ai_act.json.
ARTISTIC_DEEPFAKE_DISCLOSURE = (
    "Where the content forms part of an evidently artistic, creative, satirical, fictional or analogous work or programme, "
    "the transparency obligations set out in this paragraph are limited to disclosure of the existence of such generated "
    "or manipulated content in an appropriate manner that does not hamper the display or enjoyment of the work."
)

_NEGATED = re.compile(r"\b(?:no|not|never|without|doesn't|does not|isn't|is not|neither|nor)\b(?:\W+\w+){0,3}\W*$")


def affirmed(text: str, pattern: str) -> bool:
    """Match a stated condition without counting a nearby explicit denial."""
    for match in re.finditer(pattern, text):
        prefix = text[max(0, match.start() - 72):match.start()]
        if not _NEGATED.search(re.split(r"[.;!?]", prefix)[-1]):
            return True
    return False


def article50_facts(text: str, *, deepfake: bool) -> list[Article50Fact]:
    facts: list[Article50Fact] = []
    if affirmed(text, r"\bai (?:use|interaction) (?:is )?obvious\b|\bobvious that (?:people|visitors?|users?|a person) (?:are|is) interacting with ai\b"):
        facts.append("obvious_ai_interaction")
    # Tie the legal authorisation to the described criminal use, without extending it to a second purpose.
    authorised_sentences = [
        sentence for sentence in re.split(r"[.;!?]", text)
        if affirmed(sentence, r"\bauthori[sz]ed by law\b|\blegally (?:authori[sz]ed|permitted)\b|\bpermitted by law\b")
        and affirmed(sentence, r"\bcriminal (?:investigations?|offen[cs]es?|prosecutions?)\b"
                        r"|\b(?:detect|prevent|investigat|prosecut)\w* (?:\w+ ){0,3}(?:crimes?|offen[cs]es?)\b")
    ]
    second_use = affirmed(text, r"\b(?:also|separately) (?:uses?|used|deploys?|deployed|generat\w*|creat\w*|offers?)\b")
    if authorised_sentences and not second_use:
        facts.append("authorised_criminal_offence_use")
        if any(affirmed(sentence, r"\bcriminal investigations?\b|\b(?:detect|prevent|investigat)\w* (?:\w+ ){0,3}(?:crimes?|offen[cs]es?)\b")
               for sentence in authorised_sentences):
            facts.append("criminal_detection_prevention_or_investigation")
    if affirmed(text, r"\b(?:appropriate|adequate) safeguards? for (?:the rights and freedoms of )?third parties\b"):
        facts.append("third_party_safeguards")
    if affirmed(text, r"\bin accordance with (?:eu|union) law\b|\bcompli\w* with (?:eu|union) law\b"):
        facts.append("in_accordance_with_union_law")
    if affirmed(text, r"\b(?:available|open) (?:to|for) the public to report (?:a |any )?criminal offen[cs]es?\b"):
        facts.append("public_offence_reporting")
    if deepfake and affirmed(text, r"\b(?:evidently|clearly|explicitly) (?:artistic|creative|satirical|fictional)\b"):
        facts.append("evidently_artistic_deepfake")
    return facts
