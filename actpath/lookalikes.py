"""Words that only look like a regulated use, taken out of the text before the rules and the intent matcher read it.

A short ticket often names what the system works against ("detect and report child sexual abuse material", "deepfake
detection"), or uses a software word that is also a legal one ("terminate idle worker nodes"). Each helper takes out only
the words of the look-alike, so a text that also describes the real use keeps it ("terminates idle worker nodes and decides
which employees are dismissed"). Nothing is ever added, and the user's own words are still quoted unchanged.
"""

from __future__ import annotations

import re

# ---- Made-up or intimate material: detected and blocked, or generated? --------------------------------------------
# Article 5(1)(ba) and (bb) and Article 50(2) and (4) cover a system that "generates or manipulates" the material. A system
# that detects, blocks, reports or removes it does neither.

_MEDIA = (r"(?:images?|imagery|photos?|pictures?|pics|selfies?|videos?|clips?|films?|movies?|footage|audio|recordings?|voices?|speech|songs?|music|"
          r"texts?|essays?|articles?|posts?|reviews?|comments?|news|accounts?|profiles?|content|material|media|scenes?|tapes?|websites?|sites?|adverts?|ads?|"
          r"documents?|invoices?|products?|goods|uploads?|attachments?)")
_AI_SOURCE = r"(?:ai|artificial intelligence|chat ?gpt|gpt|llms?|bots?|machines?|computers?|algorithms?)"
_AI_MADE = (rf"{_AI_SOURCE}[- ](?:generated|written|made|created|produced|edited|manipulated)"
            rf"|(?:generated|written|made|created|produced|edited|manipulated|faked)\s+(?:by|with|using)\s+(?:an?\s+)?{_AI_SOURCE}")
_FAKE = r"deep[- ]?fakes?|face[- ]swaps?|fakes?|faked|bogus|counterfeits?|synthetic(?:ally\s+\w+)?|manipulated|doctored|cloned|cloning"
# Material with nudity or sexual activity, and the apps that make it.
INTIMATE = (r"nud(?:e|es|ity)|naked(?:ness)?|topless|porn\w*|nsfw|csam|x-rated|deep\s?nudes?|sex\s+(?:tapes?|videos?|scenes?|images?|photos?|pictures?|clips?|films?)"
            r"|(?:child(?:ren)?\s+|minors?\s+)?(?:(?:sexual|sex|child)\s+)?(?:abuse|exploitation)\s+(?:material|images?|imagery|content|videos?|pictures?|photos?|media)"
            r"|(?:sexual(?:ly\s+explicit|i[sz]ed)?|explicit|intimate|erotic|obscene|adult(?:[- ]only)?)\s+(?:(?:user|uploaded|private|profile|chat|deep[- ]?fake|fake|short)\s+){0,2}?(?:images?|imagery|photos?|pictures?|pics|videos?|clips?|films?|movies?|"
            r"scenes?|content|material|media|posts?|uploads?)")
_STRIPS = r"nudif\w*|undress\w*"
# Design that tricks people (Article 5(1)(a)): a tool that finds or removes it does not deploy it.
_TRICKS = (r"dark[- ]patterns?|(?:deceptive|manipulative)\s+(?:designs?|patterns?|interfaces?|techniques?|practices?|tactics)|subliminal\s+(?:messages?|messaging|cues?|techniques?|content|ads?|adverts?)|"
           r"fake\s+(?:countdowns?|scarcity|urgency)(?:\s+(?:timers?|clocks?|messages?|banners?))?|trick(?:s|ing)?\s+(?:people|users|customers|shoppers|players|consumers)")
_MENTION = re.compile(rf"\b(?P<ai>{_AI_MADE})\b|\b(?P<trick>{_TRICKS})\b|\b(?P<fake>{_FAKE})\b|\b(?P<intimate>{INTIMATE})\b|\b(?P<strips>{_STRIPS})\b", re.IGNORECASE)

# Readings of the intent matcher that say the system makes such material.
MADE_CATEGORIES = frozenset(("art5:nonconsensual_intimate_material", "art5:child_sexual_abuse_material_generation", "art50:synthetic_content", "art50:deepfake",
                             "art50:public_text", "art5:manipulation_or_deception"))

# What a system does to material when it makes it ...
_MAKES = (r"(?:re-?)?generat\w*|(?:re-?)?creat(?:e|es|ed|ing|or|ors|ion|ions)|mak(?:e|es|er|ers|ing)|made|produc(?:e|es|ed|ing|er|ers)|render\w*|synthesi[sz]\w*|"
          r"fabricat\w*|output\w*|turn(?:s|ed|ing)?|convert\w*|transform\w*|puts?|putting|swap\w*|replac\w*|insert\w*|add(?:s|ed|ing)?|appl(?:y|ies|ied|ying)|overlay\w*|blend\w*|"
          r"past(?:e|es|ed|ing)|morph\w*|clon(?:e|es|ing)|draw\w*|paint\w*|edit(?:s|ed|ing)?|alter\w*|(?:re)?writ(?:e|es|ing|ten)|draft\w*|compos\w*|publish\w*|post(?:s|ing)|"
          r"sell(?:s|ing)?|offer\w*|spread\w*|show(?:s|ing)?|giv(?:e|es|ing)|answer\w*|repl(?:y|ies|ying)|respond\w*|speak\w*|talk\w*|read(?:s|ing)?|sing(?:s|ing)?|call(?:s|ing)?|"
          r"play(?:s|ing)?|narrat\w*|dub(?:s|bed|bing)?|undress\w*|nudif\w*|deep[- ]?fakes?(?=\s+(?:it|them|him|her|his|their|your|you|people|someone|anyone|onto|into)\b)")
# ... and when it works against it. The first list needs the material as its object; the second also stops people or a model
# from making it ("prevents users from generating nude images").
_SPOTS = (r"detect(?:s|ed|ing|ion|or|ors)?|spot(?:s|ted|ting)?|identif\w+|recogni[sz]\w*|catch(?:es|ing)?|expos(?:e|es|ing)|unmask\w*|debunk\w*|distinguish\w*|tell(?:s|ing)?\s+apart|"
          r"flag(?:s|ged|ging)?|remov(?:e|es|ed|ing|al)|delet(?:e|es|ed|ing|ion)|tak(?:e|es|ing)\s+down|hunt(?:s|ing)?|"
          r"(?:scan|screen|check|look|search|watch|monitor|test)(?:s|ing|ning)?\s+(?:\w+\s+){0,3}?for|(?:warn|alert)\w*\s+(?:\w+\s+){0,2}?(?:about|of|against)|"
          # "détecter", "détection", "detectar", "detecció", "erkennen", "Erkennung"
          r"détect\w*|detecta\w*|detecci\w*|erkenn\w*")
_USES = rf"{_MAKES}|us(?:e|es|ed|ing)|employ\w*|exploit\w*|design\w*|display\w*|trigger\w*|with|through"
_SPOTS_TRICK = _SPOTS + r"|find(?:s|ing)?|report(?:s|ed|ing)?|filter(?:s|ed|ing)?|check(?:s|ed|ing)?|scan(?:s|ned|ning)?|audit(?:s|ed|ing)?"
_SPOTS_INTIMATE = _SPOTS + (r"|find(?:s|ing)?|report(?:s|ed|ing)?|hid(?:e|es|ing)|blur\w*|censor\w*|moderat\w*|classif\w+|sort(?:s|ed|ing)?|separat\w+|tag(?:s|ged|ging)?|label\w*|"
                            r"scan(?:s|ned|ning)?|screen(?:s|ed|ing)?|check(?:s|ed|ing)?|quarantin\w*|filter(?:s|ed|ing)?(?:\s+out)?")
_STOPS = (r"prevent\w*|stop(?:s|ped|ping)?|refus(?:e|es|ed|ing)|declin(?:e|es|ed|ing)|reject\w*|block(?:s|ed|ing)?|bans?|banning|forbids?|forbidding|prohibits?|prohibiting|disallow\w*|avoid(?:s|ing)?|"
          r"fight(?:s|ing)?|combat(?:s|ting|ing)?|protect\w*\s+(?:\w+\s+){0,3}?(?:from|against)|against")
_WATCHED = r"attempts?|requests?|prompts?|quer(?:y|ies)|users?|accounts?|people|persons?|anyone|someone|those|apps?|sites?|websites?|tools?|services?|whether|if"
_STATES = re.compile(r"\b(?:whether|if)\s+(?:an?|the|this|that|your|each|every|it|\w+)\s+(?:[\w-]+\s+){0,4}?(?:is|are|was|were|has\s+been|have\s+been|contains?|includes?|shows?)\s+(?:\w+\s+){0,2}$")
_BREAK = re.compile(r"[.;:!?\n]|\b(?:but|however|then|while|although|because)\b", re.IGNORECASE)
_GAP_STOP = re.compile(r"\b(?:with|using|via|by|through|cloth\w*|dress(?:es)?|garments?|underwear|lingerie|bikinis?)\b", re.IGNORECASE)
_NEGATED = re.compile(r"\b(?:no|not|never|nothing|nobody|none|without|nor|cannot|can't|doesn't|don't|didn't|isn't|aren't|won't|couldn't|lacks?|missing|disabled?|bypass\w*|evad\w*|"
                      r"get(?:s|ting)?\s+(?:past|around)|fail(?:s|ed|ing)?\s+to|unable\s+to|instead\s+of)\b(?:\W+\w+){0,2}\W*$", re.IGNORECASE)
_NOT_MADE = re.compile(r"\b(?:do(?:es)?\s+not|did\s+not|can\s?not|will\s+not|must\s+not|may\s+not|should\s+not|never|not|(?:do|does|did|ca|wo|must|should)n't|without|nor)"
                       r"(?:\s+(?:ever|even|actually|itself|also|be\s+able\s+to|able\s+to|allowed\s+to))?\s*$", re.IGNORECASE)
_DETECTOR = (r"(?:detect(?:ion|or|ors|ing)|classifier\w*|classification|identification|recognition|spott(?:ing|ers?)|scann(?:ers?|ing)|scans?|check(?:ers?|s|ing)|finders?|hunters?|removal|"
               r"moderation|prevention|block(?:ers?|ing|list)|erkennung)\b")
_NOUN_AFTER = rf"(?:[- ]|\s+){_DETECTOR}"
_AFTER = {
    "ai": re.compile(rf"^(?:[- ]|\s+)(?:{_MEDIA}\s+){{1,2}}?(?={_DETECTOR})", re.IGNORECASE),
    "fake": re.compile(rf"^(?:(?:[- ]|\s+){_MEDIA})?{_NOUN_AFTER}", re.IGNORECASE),
    "trick": re.compile(rf"^{_NOUN_AFTER}", re.IGNORECASE),
    "intimate": re.compile(rf"^(?:(?:[- ]|\s+)[\w-]+)?(?:{_NOUN_AFTER}|(?:[- ]|\s+)filter(?:s|ing)?\b)", re.IGNORECASE),
}
_HANDLED = (r"(?:detected|spotted|flagged|blocked|removed|deleted|filtered|reported|hidden|blurred|rejected|refused|stopped|caught|banned|quarantined|taken\s+down|not\s+allowed|forbidden)")
# A separator never holds a dash or an apostrophe: a row of dashes would otherwise split in countless ways.
_PASSIVE = re.compile(rf"^[\w'-]*(?:[^\w'-]+[\w'-]+){{0,6}}?[^\w'-]+(?:is|are|was|were|be|been|get|gets|being)\s+(?:\w+\s+){{0,2}}?{_HANDLED}\b", re.IGNORECASE)
_THEN_HANDLED = re.compile(r"^(?:[\s,;]+[\w'-]+){0,8}?[\s,;]+(?P<verb>detects?|spots?|flags?|blocks?|removes?|deletes?|filters?|reports?|hides?|blurs?|rejects?|refuses?|stops?|catch(?:es)?|takes?)\s+(?:them|it|those|these)\b",
                           re.IGNORECASE)


def _negated(text: str, start: int) -> bool:
    return bool(_NEGATED.search(text[max(0, start - 60):start]))


def _last(pattern: str, clause: str) -> re.Match[str] | None:
    found = None
    for found in re.finditer(rf"\b(?:{pattern})\b", clause, re.IGNORECASE):
        pass
    return found


def _made(clause: str, verb: re.Match[str]) -> bool:
    """The clause says the system (or its user) makes the material, and does not deny, stop or merely look for that."""
    before = clause[:verb.start()]
    if _NOT_MADE.search(before):
        return False
    guard = _last(rf"{_STOPS}|{_SPOTS_INTIMATE}", before)
    if guard is None or _negated(before, guard.start()):
        return True
    gap = before[guard.end():]
    if len(gap.split()) > 6 or re.search(r"\band\b|,", gap):
        return True
    if re.fullmatch(_STOPS, guard.group(0), re.IGNORECASE):
        return False
    # "flags that the generator makes nude images" reports a fault; "flags prompts that ask for them" is the detector's job.
    return not re.match(rf"\s*(?:\w+\s+){{0,2}}?(?:{_WATCHED})\b", gap, re.IGNORECASE)


def _worked_against(text: str, mention: re.Match[str]) -> bool:
    kind = str(mention.lastgroup)
    after = text[mention.end():]
    stop = re.search(r"[.!?\n]", after)
    after = after[:stop.start()] if stop else after
    named = _AFTER.get("intimate" if kind == "strips" else kind)
    if named and (hit := named.match(after)) and not re.match(r"\s+(?:does|do|did|is|are|was)(?:n't|\s+not)\b", after[hit.end():]):
        return not _negated(text, mention.start())
    handled = _PASSIVE.match(after)
    trick = kind == "trick"  # "hide subliminal messages in the video" is the trick itself, not a filter against it
    if handled and not (trick and handled.group(0).lower().endswith("hidden")) and not re.search(r"\b(?:not|never|n't|hardly|rarely)\b(?!\s+allowed)", handled.group(0)):
        return True
    then = _THEN_HANDLED.match(after)
    if then and not (trick and then.group("verb").lower().startswith("hide")) and not re.search(r"\b(?:not|never|nothing|nobody|can't|cannot|doesn't|don't|won't)\b", then.group(0)):
        return True
    clause = text[:mention.start()]
    breaks = list(_BREAK.finditer(clause))
    clause = clause[breaks[-1].end():] if breaks else clause
    if _STATES.search(clause):
        return True
    makes = _last(_USES if trick else _MAKES, clause)
    guard = _last(f"{_STOPS}|{_SPOTS_TRICK if trick else _SPOTS if kind in ('ai', 'fake') else _SPOTS_INTIMATE}", clause)
    if makes is not None and (guard is None or makes.start() > guard.start()):
        return not _made(clause, makes)
    if guard is None or _negated(clause, guard.start()):
        return False
    gap = clause[guard.end():]
    if len(gap.split()) > 6 or _GAP_STOP.search(gap):
        return False
    # "Detect a person in the photo and undress her", "detects a face and deepfakes it": two verbs, the second one makes the material.
    second_verb = kind == "strips" or re.match("trick", mention.group(0), re.IGNORECASE) or re.match(r"\s+(?:it|them|him|her)\b", text[mention.end():])
    return not (second_verb and re.search(r"\band\b|,", gap))


def without_detected(text: str) -> str:
    """The text without made-up or intimate material, or tricks on users, that the system only detects, blocks, reports or removes."""
    kept, position = [], 0
    for mention in _MENTION.finditer(text):
        if mention.start() < position or not _worked_against(text, mention):
            continue
        # "fake news", "AI generated product images": the noun goes with its adjective; an image generator that stops nude images still makes images.
        noun = re.match(rf"(?:[- ]{_MEDIA}\b){{1,2}}", text[mention.end():], re.IGNORECASE) if mention.lastgroup in ("ai", "fake") else None
        kept.append(text[position:mention.start()])
        position = mention.end() + (noun.end() if noun else 0)
    return " , ".join([*kept, text[position:]])


def makes_intimate(text: str) -> bool:
    """The text says outright that such material is made, whatever filter it also names ("there is no filter yet")."""
    for mention in _MENTION.finditer(text):
        if mention.lastgroup not in ("intimate", "strips") or _worked_against(text, mention):
            continue
        if mention.lastgroup == "strips":
            return True
        clause = text[:mention.start()]
        breaks = list(_BREAK.finditer(clause))
        clause = clause[breaks[-1].end():] if breaks else clause
        verb = _last(_MAKES, clause)
        if verb is not None and _made(clause, verb):
            return True
    return False
