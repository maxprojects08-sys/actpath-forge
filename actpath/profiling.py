"""Words that say a system evaluates people, which closes the Article 6(3) exception.

The last subparagraph of Article 6(3) keeps every Annex III system that profiles natural persons high-risk. Ranking,
scoring or assessing people is profiling (GDPR Article 4(4)). A plain denial ("it does not score, rank or filter
applicants") is not such a statement, so each verb is read with the words before it.
"""

from __future__ import annotations

import re

_FINITE = ("ranks", "scores", "rates", "evaluates", "assesses", "predicts", "profiles", "shortlists", "filters", "selects", "matches",
           "recommends", "monitors", "tracks")
VERB = (r"\b(?:rank\w*|scor\w*|rate[sd]?|rating|evaluat\w*|assess\w*|predict\w*|profil\w*|shortlist\w*|"
        r"filter\w*|select\w*|match\w*|recommend\w*|monitor\w*|track\w*)")
PERSON = (r"\b(?:applicants?|candidates?|people|persons?|students?|pupils?|learners?|employees?|workers?|staff|"
          r"customers?|borrowers?|tenants?|patients?|individuals?|citizens?|claimants?|beneficiaries|drivers?|"
          r"job seekers?|CVs?|résumés?|resumes?)\b")
_ACTIVE = re.compile(rf"(?P<verb>{VERB})(?:\W+\w+){{0,5}}?\W+{PERSON}", re.IGNORECASE)
_PASSIVE = re.compile(rf"{PERSON}(?:\W+\w+){{0,3}}?\W+(?:are|is|get|gets)\W+(?P<verb>{VERB})", re.IGNORECASE)
_VERB_START = re.compile(VERB, re.IGNORECASE)
_PERSON_START = re.compile(PERSON, re.IGNORECASE)

_DENIAL = re.compile(r"\b(?:no|not|never|without|neither|nor|cannot|(?:do|does|did|is|are|was|were|ca|wo|must|should|would|could)n['\u2019]t)\b",
                     re.IGNORECASE)
# After a denial, any of these starts a new statement, so what follows is no longer denied.
_NEW_STATEMENT = re.compile(
    r"[.;:!?\n]|\b(?:but|however|instead|although|though|while|whereas|unless|until|because|since|so|then|only|just|merely|"
    r"it|they|we|he|she|which|that|who|also|will|can|may|does|do|is|are|has|have|yet|rather)\b", re.IGNORECASE)
_LIST_WORD = re.compile(rf"^(?:{VERB[2:]}|and|or|nor|to)$", re.IGNORECASE)


def _denied(text: str, start: int, verb: str) -> bool:
    """True when the words before the verb deny it: "does not score, rank or filter", "without ranking"."""
    denial = next(reversed(list(_DENIAL.finditer(text, max(0, start - 160), start))), None)
    if denial is None:
        return False
    gap = text[denial.end():start]
    if _NEW_STATEMENT.search(gap):
        return False
    words = re.findall(r"[\w'\u2019-]+", gap)
    if len(words) > 12:
        return False
    only_list = all(_LIST_WORD.match(word) for word in words)
    # "does not decide and ranks applicants": "and" or a finite verb opens a new statement, except in a list of these verbs.
    if not only_list and re.search(r"\band\b", gap, re.IGNORECASE):
        return False
    if verb.lower() in _FINITE and (denial.group(0).lower() in ("no", "without") or gap.rstrip().endswith(",") or gap.split()[-1:] == ["and"]):
        return denial.group(0).lower() == "never" and only_list
    return True


def profiling_phrase(description: str) -> str | None:
    """The first words that say the system evaluates people, or None when the text says nothing of the kind or denies it."""
    text = description or ""
    found = [match for start in _VERB_START.finditer(text) if (match := _ACTIVE.match(text, start.start()))]
    found += [match for start in _PERSON_START.finditer(text) if (match := _PASSIVE.match(text, start.start()))]
    said = [match for match in found if not _denied(text, match.start("verb"), re.match(r"\w+", match.group("verb")).group(0))]
    # A phrase on one line reads better than one that joins the title and the first words of the description.
    said.sort(key=lambda match: ("\n" in match.group(0), match.start()))
    return said[0].group(0) if said else None
