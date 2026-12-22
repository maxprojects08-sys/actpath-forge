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

_AUXILIARY = r"(?:(?:do|does|did|can|will|must|should|would|could|may|to)\s+not|cannot|(?:do|does|did|ca|wo|must|should|would|could)n['\u2019]t)"
_DENIAL = re.compile(rf"\b(?:(?P<auxiliary>{_AUXILIARY})|no|not|never|without|neither|nor|(?:is|are|was|were)n['\u2019]t)\b", re.IGNORECASE)
# After a denial, any of these starts a new statement, so what follows is no longer denied.
_NEW_STATEMENT = re.compile(
    r"[.;:!?\n]|\s[-\u2013\u2014]\s|\b(?:but|however|instead|although|though|while|whereas|unless|until|because|since|so|then|only|just|merely|"
    r"it|they|we|he|she|which|that|who|also|will|can|may|does|do|is|are|has|have|yet|rather|"
    r"before|after|when|once|by|during|needs?|requires?|waits?|asks?|rel(?:y|ies)|depends?)\b", re.IGNORECASE)
_LIST = rf"(?:{VERB[2:]}|and|or|nor|to|any|an?|the|such|automatic|automated|individual|\w+ly)"
_LIST_ONLY = re.compile(rf"\W*(?:{_LIST}\W+)*", re.IGNORECASE)
# "not used for ranking", "does not involve scoring", "no performance scoring": the denied activity itself.
_DENIED_ACTIVITY = re.compile(
    r"\W*(?:(?:being |to be )?(?:used|intended|meant|designed|made|built|trained|responsible|suitable)\W+(?:for|in)\W+|"
    r"use\W+(?:ai|it|this|them|(?:the|this|an?|our)\W+(?:ai|system|tool|model|output|results?))\W+(?:for|in)\W+|"
    r"(?:involve|include|do|perform|offer|provide|support|carry out|cover|contain|allow|mean)s?\W+|for\W+|in\W+)?"
    rf"(?:{_LIST}\W+)*(?:(?!human|person|people|manual|recruiter|manager|staff|input|review|oversight|intervention|one\b)[\w-]+\W+)?", re.IGNORECASE)
_NEXT_IN_LIST = re.compile(r"[^,.;:!?\n]*?(?:,[^,.;:!?\n]*?)*?\b(?:or|nor)\s+(?:\w+ly\s+)?(\w+)", re.IGNORECASE)


# "No applicant is ranked", "no job applicants are scored", but not "no more than ten applicants are scored".
_NOBODY = re.compile(r"\bno\s+(?:[\w-]+\s+)?$", re.IGNORECASE)


def _form(verb: str) -> str:
    return "ing" if verb.endswith("ing") else "finite" if verb in _FINITE else "base"


def _same_form(word: str, form: str) -> bool:
    return word.endswith(("ing", "ation", "ment")) if form == "ing" else word.endswith("s") if form == "finite" else not word.endswith(("s", "ing"))


def _denied(text: str, start: int, verb: str) -> bool:
    """True only when the words before the verb clearly deny it: "does not score, rank or filter", "without ranking".

    A doubtful text counts as a statement, because a wrong denial would open the Article 6(3) exception."""
    denial = next(reversed(list(_DENIAL.finditer(text, max(0, start - 160), start))), None)
    if denial is None:
        return False
    gap, form = text[denial.end():start], _form(verb.lower())
    if _NEW_STATEMENT.search(gap) or len(gap.split()) > 12:
        return False
    if _LIST_ONLY.fullmatch(gap):
        # "does not decide, ranks applicants" and "without scores, ranking them": a comma alone joins nothing.
        return "," not in gap or bool(re.search(r"\b(?:or|nor)\W*$", gap, re.IGNORECASE)) or _list_goes_on(text, start, form)
    last = next(reversed(list(re.finditer(r",|\b(?:or|nor|and)\b", gap, re.IGNORECASE))), None)
    if last is None:
        if form == "base":  # "does not decide who to rank", "is not used to score"
            return bool(denial["auxiliary"]) or denial.group(0).lower() in ("not", "never")
        return form == "ing" and bool(_DENIED_ACTIVITY.fullmatch(gap))
    if not _LIST_ONLY.fullmatch(gap[last.end():]):  # "does not store CVs, recruiters rank applicants": a new subject
        return False
    if last.group(0) == ",":
        item = re.findall(r"[\w'-]+", gap[:last.start()].rsplit(",", 1)[-1].lower())
        return form == "base" and bool(denial["auxiliary"]) or any(_same_form(word, form) for word in item) and _list_goes_on(text, start, form)
    return last.group(0).lower() in ("or", "nor")


def _list_goes_on(text: str, start: int, form: str) -> bool:
    """True when "or" and a verb of the same form follow: "score, RANK or filter applicants"."""
    after = _NEXT_IN_LIST.match(text, start, start + 200)
    return bool(after) and _same_form(after.group(1).lower(), form)


def profiling_phrase(description: str) -> str | None:
    """The first words that say the system evaluates people, or None when the text says nothing of the kind or denies it."""
    text = description or ""
    found = [match for start in _VERB_START.finditer(text) if (match := _ACTIVE.match(text, start.start()))]
    found += [match for start in _PERSON_START.finditer(text) if (match := _PASSIVE.match(text, start.start()))
              and not _NOBODY.search(text, max(0, start.start() - 40), start.start())]
    said = [match for match in found if not _denied(text, match.start("verb"), re.match(r"\w+", match.group("verb")).group(0))]
    # A phrase on one line reads better than one that joins the title and the first words of the description.
    said.sort(key=lambda match: ("\n" in match.group(0), match.start()))
    return said[0].group(0) if said else None
