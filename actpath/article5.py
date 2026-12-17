"""Conservative intake refinements for Article 5(1)(a), (b), (c), (e) and (f).

These are suggestions from stated facts, not a finding of legal compliance.
Sources: data/ai_act.json, text_art_5_point_{a,b,c,e,f}_par_1 (EUR-Lex Article 5).
Keep the existing practice-code contract; both graph and reference engines receive
identical codes, and explicit answers can still override the intake suggestions.
"""

from __future__ import annotations

import re

# Material distortion: a consequential choice the person would otherwise not make.
_CHANGED_CHOICE = (
    r"\bwould (?:not otherwise|otherwise (?:not|refuse|reject|decline|wait|keep|pursue|avoid))\b"
    r"|\bwould have (?:otherwise )?(?:waited|refused|rejected|declined|kept|pursued|avoided)\b"
    r"|\b(?:materially distort\w*|appreciably impair\w*)\b"
)
_HARM = (
    r"\b(?:significant|substantial|serious|severe) (?:financial |economic |physical |psychological )?"
    r"(?:harm|loss|debt|hardship|injur\w*|damage)\b"
    r"|\b(?:financial |economic |physical |psychological )?harm (?:is|was|would be) (?:significant|substantial|serious|severe)\b"
    r"|\b(?:unable to|prevent\w* from|depriv\w* of) (?:get|getting|receiv\w*|access\w*)?\s*(?:essential|necessary|urgent|life-saving) (?:medical )?(?:care|treatment|services)\b"
)
_DECEPTION = (
    r"\b(?:deliberately|purposefully|intentionally|knowingly)\b[^.!?;]{0,130}"
    r"\b(?:false|misrepresent\w*|mislead\w*|deceiv\w*|fabricat\w*)\b"
    r"|\b(?:subliminal|below (?:the threshold of )?(?:consciousness|awareness)|"
    r"outside (?:users?'?|people's|their) awareness)\b"
    r"|\b(?:deceptive|manipulative) (?:technique|tactic|interface|design|prompt)s?\b"
)
_VULNERABILITY = (
    r"\b(?:age[- ]related vulnerab\w*|older adults?'? (?:vulnerab\w*|age)|"
    r"disability[- ]related (?:dependen\w*|vulnerab\w*)|vulnerab\w* (?:due to|because of) (?:age|disabilit\w*)|"
    r"(?:economic|financial|social) (?:distress|hardship|vulnerab\w*|dependen\w*)|"
    r"(?:imminent|immediate) (?:loss of housing|eviction))\b"
)
_NO_HARM = r"\b(?:not reasonably likely to cause|does not cause and is not likely to cause|neither causes nor is reasonably likely to cause) significant harm\b"
_NEGATION = r"\b(?:not|no|never|without|neither|cannot|can't|doesn't|don't|isn't)\b[^,;.!?]{0,45}$"


def _negated(text: str, start: int) -> bool:
    return bool(re.search(_NEGATION, text[max(0, start - 55):start]))


def _affirmed(pattern: str, text: str) -> bool:
    """A nearby negation is not evidence that a condition is present."""
    return any(not _negated(text, m.start()) for m in re.finditer(pattern, text))


def sole_safety_claim(text: str) -> bool | None:
    """True permits a narrow removal; False vetoes a generic safety signal; None abstains."""
    prevention = r"\b(?:solely|only|exclusively) to prevent (?:an? )?(?:\w+ ){0,3}(?:safety incident|accident|injury)\b"
    # Other wordings already match extraction's generic safety signal. Check
    # them for contradictions, but do not grant them a new removal rule.
    purpose = prevention + (
        r"|\b(?:solely|only|exclusively) to prevent (?:\w+ ){0,2}(?:injuries|accidents)\b"
        r"|\b(?:solely|only|exclusively|purely) for (?:\w+ )?safety\b"
    )
    if not re.search(purpose, text):
        return None
    # Unlike a positive fact, exclusivity cannot be inferred if also denied.
    if any(_negated(text, m.start()) for m in re.finditer(purpose, text)):
        return False
    # Ignore explicit denials only. An unresolved competing use precludes a safety-only inference.
    denied_use = r"(?:productivity|discipline|performance|dismissal|layoffs?|promotion|evaluation|monitoring)"
    remaining = re.sub(
        rf"\b(?:it|the system) (?:is not used|is never used) for {denied_use}"
        rf"(?:\s*(?:,|or|and)\s*{denied_use})*(?=\s*[.!?;]|$)", " ", text
    )
    competing = r"\b(?:productivity|disciplin\w*|performance|dismiss\w*|lay[ -]?offs?|promot\w*|evaluat\w*|monitor\w*)\b"
    if re.search(competing, remaining):
        return False
    return True if re.search(prevention, text) else None


def practice_adjustments(description: str) -> tuple[set[str], set[str]]:
    """Return independently supported practice additions and narrow exclusions.

    Never infer that a live remote biometric search meets Article 5(1)(h), (2)-(5)
    from a free-text assertion of necessity or prior authorisation.
    """
    text = re.sub(r"\s+", " ", description.casefold().replace("’", "'")).strip()
    add: set[str] = set()
    remove: set[str] = set()
    distorted = _affirmed(_CHANGED_CHOICE, text)
    harmful = _affirmed(_HARM, text)
    deceptive = _affirmed(_DECEPTION, text)
    # (a): deception/subliminal technique AND material distortion AND significant harm,
    # including harm to another person. A bare decision or persuasion cue is insufficient.
    if deceptive and distorted and harmful:
        add.add("manipulation_or_deception")
    if re.search(_NO_HARM, text) and not harmful and re.search(
        r"\b(?:no (?:stake (?:or|and) lasting consequence|actual harm|significant harm)|neither causes)\b", text
    ):
        remove.add("manipulation_or_deception")
    # (b): the exploited vulnerability must arise from one of the enumerated causes,
    # and materially distorted behaviour must cause or be likely to cause significant harm.
    exploited = _affirmed(r"\b(?:exploit\w*|take\w* advantage of|prey\w* on)\b", text)
    if exploited and _affirmed(_VULNERABILITY, text) and distorted and harmful:
        add.add("exploitation_of_vulnerability")
        # Do not let generic pressure/changed-choice cues conflate (a) with (b).
        # Separate, affirmed deception is still compatible with both points.
        if not deceptive and not _affirmed(r"\b(?:deceiv\w*|decept\w*|mislead\w*|misrepresent\w*|manipulat\w*|subliminal|trick\w*|false|fake|dark pattern|subconscious|cognitive bias)\b", text):
            remove.add("manipulation_or_deception")
    # (c)(ii): unjustified or disproportionate detrimental treatment need not be
    # across unrelated contexts, but it must result from social conduct scoring over time.
    conduct = _affirmed(r"\b(?:score\w*|rat(?:e|es|ing|ed)|classif\w*)\b[^.!?;]{0,100}\b(?:personal conduct|social behavio[u]r|personal characteristics|social conduct)\b", text)
    period = _affirmed(r"\b(?:over (?:a|an|\d+|the) (?:day|week|month|year|period)\w*|over time|across (?:weeks|months|years))\b", text)
    detriment = _affirmed(r"\b(?:bar\w*|ban\w*|den(?:y|ies|ied)|exclud\w*|refus\w*|penal\w*|suspend\w*)\b", text)
    disproportionate = _affirmed(r"\b(?:disproportionate|unjustified)\b", text)
    if conduct and period and detriment and disproportionate:
        add.add("social_scoring")
    # (e): direct voluntary enrolment + express denial of scraping either named
    # source. An affirmative collection from either source prevents exclusion.
    direct = _affirmed(r"\b(?:photos?|images?|facial images) (?:are )?(?:supplied|submitted|provided|uploaded) directly by (?:individual )?(?:volunteers|participants|the individuals?)\b", text)
    denial = re.search(r"\b(?:does not|do not|never) (?:scrape|crawl|harvest) (?:the )?(?:internet|web) (?:or|nor|and) (?:cctv|closed-circuit television)\b", text)
    if direct and denial:
        remaining = text[:denial.start()] + " " + text[denial.end():]
        if not re.search(r"\b(?:scrap\w*|crawl\w*|harvest\w*)\b", remaining) and not re.search(r"\b(?:internet|web|cctv|closed-circuit television)\b", remaining):
            remove.add("untargeted_facial_scraping")
    # (f): a clearly sole safety purpose is a limited exception, not an exemption
    # from Annex III or the rest of the Act. Do not ignore a competing use.
    if sole_safety_claim(text) and _affirmed(r"\b(?:emotion\w*|emotional state|feelings)\b", text):
        remove.add("emotion_workplace_or_school")
    return add - remove, remove
