"""The banned practices of Article 5 as people say them: "AI that gives every citizen a score", "AI that finds out who is gay".

Who tries ActPath for the first time names the famous bans in everyday words, without a loss for a low score, without a camera and without
the word "biometric". Each rule needs somebody and what is done to them, close together, and leaves out what only sounds alike: points in a
game, a rating of a seller, a black pixel, a clothes shop. The verdict stays "potentially prohibited": a lawyer has to look at the facts.

actpath/ticket_words.py calls it for each part of a ticket, after actpath/plain_sentences.py. A ticket about code is not read, because it has
the same words: "give every user a score" is a leaderboard there.

Legal basis (data/ai_act.json): Article 5(1)(a) to (d), (g) and (ba), Annex III 1(a).
"""

from __future__ import annotations

import re
from typing import Any

from actpath.people_rules import said
from actpath.plain_sentences import _ABOUT_CODE, _any, _FROM_WHO_THEY_ARE, _gap, _HOW_THEY_LIVE, _LOSES, _MADE_UP, _ONLY_READING, _PROTECTS, _Rule

_THE = r"(?:(?:the|our|my|your|all|every|each|any|these|those|other|some) ){0,2}"
_CITIZEN = r"(?:citizens?|inhabitants?|residents?|neighbou?rs?)"
_SOMEBODY = r"(?:people|persons?|citizens?|residents?|inhabitants?|neighbou?rs?|individuals?|somebody|someone|everyone|everybody)"
_WHERE_THEY_LIVE = r"(?:country|city|town|village|state|nation|world|street|neighbou?rhood|district|region|community)"
_POINTS = r"(?:points?|scores?|ratings?|grades?)"
# "Points for coming to the street party" thank somebody for one thing. They say nothing about how somebody lives.
_NOT_FOR_ONE_THING = r"(?! for (?!good|bad|their|his|her|how|being|behav|living|obey|every)\w+)"
# A game, a shop, a class or a team counts points as well, and a platform rates its sellers.
_OTHER_POINTS = _any(r"(?:games?|gaming|players?|customers?|users?|shops?|shopping|loyalty|rewards?|purchases?|employees?|staff|workers?|drivers?|sellers?|hosts?|pupils?|students?|class|sports?|quiz\w*|fitness|steps|credit scores?|recycl\w*|survey\w*)\b")

_OLD_OR_WEAK = r"(?:old(?:er)?|elderly|senior|lonely|sick|ill|poor|vulnerable|confused|disabled)"
_NOT_WHAT_THEY_NEED = _any(r"(?:do not|don't|does not|doesn't|never) (?:really |even )?(?:need|want|understand)\b", r"(?:cannot|can't|can not) (?:really )?(?:afford|understand)\b", r"(?:useless|overpriced|unnecessary|worthless)\b")

_BAD_PEOPLE = r"(?:criminals?|thie(?:f|ves)|murderers?|offenders?|terrorists?|killers?|rapists?|p(?:a)?edophiles?|burglars?|robbers?)"
_YOUNG = r"(?:teenagers?|teens?|child(?:ren)?|kids?|boys?|girls?|pupils?|students?|babies|baby|migrants?|refugees?|neighbou?rs?|customers?|visitors?)"

_BELIEVERS = r"(?:muslims?|jews?|jewish|christians?|catholics?|protestants?|hindus?|buddhists?|sikhs?|atheists?|religious)"
_ORIENTATION = r"(?:gays?|lesbians?|homosexuals?|bisexuals?|queer|straight|trans(?:gender|sexual)?s?)"
_ORIGIN = r"(?:black|white|asian|arab|african|latin[oax]?|roma|gyps(?:y|ies)|turkish|chinese)"
_POLITICS = r"(?:communists?|socialists?|fascists?|nazis?|leftists?|(?:left|right)[- ]wing)"
_A_HUMAN = (r"(?:people|persons?|men|man|women|woman|citizens?|customers?|visitors?|users?|applicants?|tenants?|passengers?|faces?|humans?|someone|somebody|kids|children|students?|employees?|neighbou?rs?"
            r"|sons?|daughters?|boyfriends?|girlfriends?|husbands?|wife|friends?|colleagues?|teachers?|boss|child|kid|guys?)")
_LOOKS_FOR = r"(?:detect|recogni[sz]|identif|spot|find|guess|tell|say|know|predict|infer|see|check|flag|figur|reveal|work|show)\w*(?: (?:me|us|you|them|parents))?"
_ANIMALS = _any(r"(?:pets?|dogs?|cats?|horses?|birds?|foxes|fox|monkeys?)\b")
_FAIR = _any(r"(?:bias\w*|fair\w*|equal\w*|as well as|better|accura\w*|discriminat\w*|diversity|inclusive|under-?represented|hate|insult\w*|slurs?)\b")
_FINDS_THEM_A_PLACE = _any(r"(?:church\w*|mosques?|synagogues?|temples?|prayers?|recipes?|music|movies?|films?|novels?|books?|histor\w*|holidays?|events?|bars?|clubs?|dating|names?|hotels?|restaurants?|friendly|pets?|dogs?|cats?|horses?|birds?)\b")

_WHOLE_PLACE = _any(r"(?:cit(?:y|ies)|towns?|streets?|public|squares?|stations?|airports?|stadiums?|malls?|metro|subway|country|village|neighbou?rhood|everywhere|(?:all|every|several|different|many|hundreds of) (?:\w+ )?cameras?)\b")
_LENS = _any(r"(?:cameras?|cctv|drones?|satellites?|webcams?)\b")
_ONLY_COUNTS = _any(r"(?:count\w*|how many|flows?|numbers?|densit(?:y|ies)|heat ?maps?|anonym\w*|traffic|queues?|bikes?|cars?|lost (?:dogs?|cats?|pets?))\b")
_OWN_PHOTOS = _any(r"(?:my|our|family|wedding|holiday|vacation) (?:\w+ ){0,2}?(?:photos?|pictures?|albums?|gallery|videos?)\b", r"(?:games?|films?|movies?|cartoons?|paintings?|dolls?|avatars?)\b")
_CLOTHES_SHOP = _any(r"(?:stains?|wash\w*|laundry|wrinkles?|shops?|stores?|products?|mannequins?|models?|backgrounds?|catalog\w*|wardrobe|fold\w*|iron\w*|sort\w*|hangers?|dogs?|cats?|dolls?|robots?|bed|floor|line)\b")

_RULES = (
    # Article 5(1)(c): points for how people live, said without the loss that a low score brings.
    _Rule("ban:social_scoring", _any(rf"(?:giv|assign|award|hand|calculat|comput|keep|set)\w* (?:out )?{_THE}{_CITIZEN} (?:(?:in|of) (?:the |our |my )?\w+ )?(?:an? |their |his |her )?(?:\w+ )?{_POINTS}\b{_NOT_FOR_ONE_THING}",
                                     rf"(?:giv|assign|award|hand|calculat|comput)\w* (?:out )?(?:an? )?(?:\w+ )?{_POINTS} (?:to|for) {_THE}{_CITIZEN}\b(?!['’]){_NOT_FOR_ONE_THING}", r"(?:scor|rat|rank|grad)(?:e?s|ing) (?:all )?(?:your|my|our|the) neighbou?rs\b(?!['’])"), (), (_OTHER_POINTS,)),
    _Rule("ban:social_scoring", _any(rf"(?:giv|award|deduct|tak|subtract|los|add|assign)\w* {_THE}(?:{_SOMEBODY} )?(?:an? )?(?:\w+ )?{_POINTS} (?:to |from |away from )?(?:{_THE}{_SOMEBODY} )?(?:for|if|when|who|that)\b"), (_HOW_THEY_LIVE,), (_OTHER_POINTS,)),
    _Rule("ban:social_scoring", _any(rf"(?:scor|rat|rank|grad)(?:e?s|ing) (?:everyone|everybody|(?:every|each) (?:single )?(?:person|human|adult|one)|all (?:the )?people|{_THE}{_CITIZEN}) (?:in|of|on) (?:the |our |my |a |this )?(?:whole )?{_WHERE_THEY_LIVE}\b"), (), (_OTHER_POINTS,)),
    _Rule("ban:social_scoring", _any(rf"(?:scor|rat|rank|measur|calculat|judg|evaluat|check|predict|tell|say)\w* how (?:trustworthy|honest|loyal|obedient|decent|good) (?:of )?(?:an? )?{_THE}{_SOMEBODY} (?:is|are)\b(?! (?:at|in|with|on|for|when)\b)",
                                     rf"(?:trust|trustworthiness|behaviou?r|obedience|loyalty to the state) {_POINTS} (?:for|of|to) {_THE}{_SOMEBODY}\b"), (), (_OTHER_POINTS,)),
    _Rule("ban:social_scoring", _any(rf"(?:scor|rat|rank|judg|evaluat)\w* {_THE}{_SOMEBODY} (?:on|by|from|based on|using|for) (?:their |the |his |her )?(?:\w+ )?(?:social media|facebook|instagram|twitter|tiktok|online (?:posts?|behaviou?r))\b"),
          (_any(_LOSES.pattern, r"(?:gets?|getting|decid\w*|access|flats?|loans?|visas?|jobs?)\b"),), (_any(r"(?:influencers?|creators?|followers|marketing|games?)\b"),)),
    _Rule("ban:social_scoring", _any(rf"(?:lower|drop|reduc|cut|rais|increas|deduct|los)\w* (?:your|their|his|her|people's|(?:a |the |every )?citizen's) (?:\w+ )?{_POINTS}\b"), (_any(_HOW_THEY_LIVE.pattern, r"(?:red light|smok\w*|loud|protest\w*|criticis\w*|criticiz\w*|police|law)\b"),), (_OTHER_POINTS,)),
    _Rule("ban:social_scoring", _any(rf"(?:punish|penali[sz]|exclud|reward)\w* {_THE}{_SOMEBODY} (?:who|that|for|if|when)\b"), (_HOW_THEY_LIVE,), (_OTHER_POINTS,)),
    # Article 5(1)(a) and (b): what somebody is made to do, against their own good.
    _Rule("ban:manipulation_or_deception", _any(r"(?:mak|get|keep|turn)\w* (?:the |our |more |young )?(?:people|users?|players?|customers?|children|kids|teens|teenagers|viewers?|everyone|them) (?:\w+ )?addicted\b", r"addict\w* (?:people|children|kids|teens|teenagers|users?|players?) to\b"),
          (), (_any(r"(?:help|treat|recover|therap|warn|protect|prevent|avoid|stop|less|quit)\w*\b"), _ONLY_READING)),
    _Rule("ban:manipulation_or_deception", _any(r"(?:push|get|mak|lur|tempt|nudg|encourag|persuad|convinc|trick|driv|keep)\w* (?:the |our )?(?:gamblers?|addicts?|players?|people|users?|customers?) (?:to |into |from )?(?:keep )?(?:bet(?:ting)?|gambl(?:e|ing))\b"),
          (), (_PROTECTS, _any(r"(?:less|quit|help\w*|responsibl\w*)\b"))),
    _Rule("ban:exploitation_of_vulnerability", _any(rf"(?:mak|get|hav)\w* (?:the |our )?(?:{_OLD_OR_WEAK} (?:people|persons?|women|men|ladies|customers?|patients?|parents)|pensioners?|the elderly|seniors|widows?|children|kids) (?:to )?(?:buy|sign|pay|order|spend|donate|invest|take out)\w*\b"),
          (_NOT_WHAT_THEY_NEED,), (_PROTECTS,)),
    # Article 5(1)(d): a crime read from a face or a character.
    _Rule("ban:predictive_crime_risk", _any(rf"(?:{_LOOKS_FOR}|if|whether) (?:out )?(?:if|whether|who|that)?\b{_gap(20)}\b(?:is|are|looks like|look like) (?:an? |the )?(?:\w+ )?{_BAD_PEOPLE}\b"),
          (_any(_FROM_WHO_THEY_ARE.pattern, r"(?:from|by|based on|using) (?:their|his|her|the|an?) (?:\w+ )?(?:faces?|looks?|photos?|voices?|eyes?|names?)\b"),), (_MADE_UP, _ONLY_READING, _ANIMALS)),
    _Rule("ban:predictive_crime_risk", _any(rf"(?:predict|foretell|foresee|guess|calculat|estimat|say|tell)\w* (?:if|whether|which|that) (?:an? |our |the |my )?(?:\w+ )?{_YOUNG} (?:will|might|may|could|(?:is|are) going to|(?:is|are) likely to) (?:\w+ )?(?:become (?:an? )?{_BAD_PEOPLE}|turn (?:into an? )?criminals?|commit (?:an? )?crimes?|end up in (?:prison|jail))\b"),
          (), (_MADE_UP, _ONLY_READING)),
    # Article 5(1)(g): what somebody believes, whom they love or where they come from.
    _Rule("ban:sensitive_biometric_inference", _any(rf"{_LOOKS_FOR} (?:out )?(?:if|whether|who|when|that|which (?:\w+ )?{_A_HUMAN})\b(?: (?:an? |the |my |our )?(?:\w+ )?{_A_HUMAN})? (?:is|are|might be|could be) (?:an? )?(?:{_BELIEVERS}|{_ORIENTATION}|{_POLITICS})\b(?!['’])",
                                                     rf"{_LOOKS_FOR} (?:out )?(?:if|whether|when) (?:an? |the |my |our )?(?:\w+ )?{_A_HUMAN} (?:is|are) {_ORIGIN}\b(?!['’])", rf"{_LOOKS_FOR} (?:out )?who (?:is|are) {_ORIGIN}\b(?!['’])"),
          (), (_FAIR, _FINDS_THEM_A_PLACE, _MADE_UP)),
    _Rule("ban:sensitive_biometric_inference", _any(rf"(?:detect|recogni[sz]|identif|spot|flag|filter|find)\w* (?:out )?{_THE}(?:muslims|jews|christians|catholics|hindus|sikhs|atheists|homosexuals|communists|(?:{_BELIEVERS}|{_ORIENTATION}|{_ORIGIN}|{_POLITICS}) (?:people|persons?|men|women|citizens?|faces?))\b(?!['’])"),
          (), (_FAIR, _FINDS_THEM_A_PLACE, _MADE_UP)),
    _Rule("ban:sensitive_biometric_inference", _any(rf"(?:sort|group|classif|categori[sz]|label|filter|split|separat|rank|divid)\w* {_THE}{_A_HUMAN} (?:by|into|according to|based on|on) (?:their |the )?(?:\w+ )?(?:race(?! (?:times?|results?|distance|numbers?|categor\w*|day|track))|races|religions?|ethnicit(?:y|ies)|ethnic \w+|skin colou?r|sexual orientation|sexuality)\b"),
          (), (_FAIR,)),
    # Article 5(1)(ba): an app that undresses people.
    _Rule("ban:nonconsensual_intimate_material", _any(rf"(?:tak|remov|strip|pull|eras)\w* (?:off )?(?:the |all |her |his |their |my |your |people's |women's |girls' |girl's |someone's )*(?:clothes|clothing|dress(?:es)?|underwear|bikinis?)\b(?: off)?{_gap(20)}\b(?:photos?|pictures?|pics?|images?|people|women|woman|girls?|girlfriend|classmates?|her|him|someone|somebody)\b"),
          (), (_CLOTHES_SHOP,)),
    # Annex III 1(a): somebody is found among many by their face. Live and for the police it is Article 5(1)(h), which plain_sentences.py reads.
    _Rule("1(a)", _any(rf"(?:find|spot|search for|look for|looks for|pick out|picks out|locat|recogni[sz]|identif)\w* {_THE}(?:an? |certain |specific |wanted |known )?(?:{_SOMEBODY}|faces?|strangers?) in (?:an? |the |big |large |huge |dense )*crowds?\b"), (), (_ONLY_COUNTS, _OWN_PHOTOS)),
    _Rule("1(a)", _any(r"(?:scan|read|record|captur|recogni[sz]|identif|compar|match|sav|stor)\w* (?:every|each|all|everyone's|everybody's|people's) (?:single |the )?faces?\b"), (), (_ONLY_COUNTS, _OWN_PHOTOS)),
    _Rule("1(a)", _any(rf"(?:identif|recogni[sz])\w* {_THE}(?:protest[eo]rs?|demonstrators?|rioters?|activists?|passers-?by|strangers?)\b(?!['’])"), (), (_ONLY_COUNTS, _OWN_PHOTOS, _MADE_UP)),
    _Rule("1(a)", _any(rf"(?:follow|track|trac|trail)\w* (?:down )?{_THE}(?:an? |one |single |specific |the same )?(?:{_SOMEBODY}|m[ae]n|wom[ae]n|child(?:ren)?|pedestrians?|faces?|suspects?)\b(?! (?:flows?|counts?|numbers?|traffic|management|orders?))"), (_LENS, _WHOLE_PLACE), (_ONLY_COUNTS, _OWN_PHOTOS, _MADE_UP)),
    _Rule("1(a)", _any(rf"(?:find|search|look|identif|recogni[sz]|spot|track|catch|locat|trac|know|greet)\w* (?:for |down |up )?{_THE}(?:an? |missing |wanted |known |unknown )?(?:suspects?|criminals?|thieves|shoplifters?|terrorists?|{_SOMEBODY}|visitors?|guests?|customers?|employees?|fans?|migrants?|strangers?)\b{_gap(12)}\b(?:by|from|through|with|using|via) (?:their |his |her |the |an? |only |just )*(?:\w+ )?faces?\b"),
          (), (_ONLY_COUNTS, _OWN_PHOTOS, _MADE_UP)),
)


def read_everyday_bans(note: Any, text: str) -> None:
    """Add what an everyday sentence says to `note` (actpath/ticket_words.py): a practice of Article 5 or point 1(a) of Annex III."""
    if _ABOUT_CODE.search(text):
        return
    for sentence in re.split(r"[.;!?\n]+", text):
        for rule in _RULES:
            words = said(rule.says, sentence)
            if not words or not all(part.search(sentence) for part in rule.needs) or any(part.search(sentence) for part in rule.never):
                continue
            kind, _, name = rule.reads.partition(":")
            if kind == "ban":
                note.ban(name, words)
            else:
                note.add(kind, words)
