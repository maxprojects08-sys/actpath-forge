"""Plain first tries: "The police want to know who will commit a crime next year, from their age, address and family".

Somebody who tries ActPath for the first time types one short sentence, without the words of the Act and often without the word for the
product. Who does what to whom then decides. Each rule below needs every part of the use that the Act names, close together, and leaves
out the neighbours that only sound alike: a warning about tricksters, a job for whoever is nearest, a bot that tells applicants the way.

actpath/ticket_words.py calls it for each part of a ticket, after its own rules, so it only fills what they left open.

Legal basis (data/ai_act.json): Article 5(1)(a), (b), (d), (f), (g) and (h), Annex III 1(a), 1(c), 2, 3(a), 3(c), 3(d), 4(a), 4(b), 5(a), 5(d), 6(a),
6(b), 6(d), 7(b), 7(d), Article 6(1) with Annex I (medical devices), Article 50(3).
"""

from __future__ import annotations

import re
from typing import Any, NamedTuple

from actpath.people_rules import said


def _gap(length: int) -> str:
    """Up to this many characters of the same sentence."""
    return rf"[^.;!?\n]{{0,{length}}}?"


def _any(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(rf"\b(?:{alternative})" for alternative in alternatives))


# --- who and where ---------------------------------------------------------------------------------------------------------------
_SOMEBODY = r"(?:some(?:body|one)|a (?:person|man|woman|family|citizen|resident|household)|people|persons?|families|citizens?|residents?|households?|parents|students?|they|he|she)"
_STAFF = r"(?:people|staff|employees?|workers?|colleagues?|drivers?|couriers?|riders?|nurses?|agents?|pickers?|packers?|cashiers?|cleaners?|team members?|those)"
_POLICE = _any(r"(?:police|law enforcement|detectives?|investigators?|prosecutors?|interrogat\w*)\b")
_NO_POLICE = _any(r"(?:not|no|without|never)\b (?:for |by |with |in |the |any )*(?:police|law enforcement)\b")
_PUBLIC_BODY = _any(
    r"(?:town|city|council|municipalit(?:y|ies)|state|government|ministry|county|job ?cent(?:re|er)|social (?:services|office)|(?:public|welfare|benefits?|housing) (?:office|authority|agency))\b")
_CAMERA = _any(r"(?:cameras?|cctv|webcams?|video\w*|footage|photos?|pictures?|selfies?|faces?|facial)\b")
_AT_THE_BORDER = _any(r"(?:at|on|near|along|across|crossing|cross) (?:the |our )?borders?\b", r"border (?:police|guards?|control|crossings?|agency|cameras?|drones?)\b")
_WATCHES = _any(r"(?:cameras?|drones?|sensors?|scanners?|radars?|satellites?|video\w*|images?)\b")
_CARE = _any(r"(?:nurses?|doctors?|hospitals?|emergenc\w*|paramedics?|ambulances?|112|911|999)\b")
# Whoever warns people of a trick, or keeps children from harm, does the opposite of the practice.
_PROTECTS = _any(r"(?:protect|warn|prevent|block|detect|report|avoid|scam|fraud|fake|careful|safe)\w*\b", r"(?:against|away from|not to|stops?|learns?|teach(?:es)?)\b")

# --- what the AI does ------------------------------------------------------------------------------------------------------------
_PICKS = _any(r"(?:sort|pick|choos|rank|rat(?:e|es|ing)|scor|filter|select|reject|screen|shortlist|evaluat|assess|judg|match|compar|decid)\w*\b")
_CHOOSES = _any(_PICKS.pattern, r"(?:interview|read|test|analy[sz]|check)\w*\b")
_ASSESSES = _any(r"(?:say|tell|scor|rat(?:e|es|ing)|predict|assess|estimat|calculat|check|evaluat|rank|flag|decid|warn|show|judg|know)\w*\b")
_MOOD = r"(?:angry|annoyed|upset|sad|happy|unhappy|nervous|stressed|bored|frustrated|afraid|scared|excited|irritated|in a (?:bad|good) mood)"
_HEARD_OR_SEEN = _any(r"(?:hears?|listens?|voices?|phone|calls?|sounds?|cameras?|webcams?|faces?|video\w*)\b")
_WRITTEN = _any(r"(?:written|writes?|chats?|e-?mails?|messages?|texts?|reviews?|comments?|tickets?|surveys?|transcripts?)\b")


class _Rule(NamedTuple):
    reads: str  # "ban:" and a practice, "flag:" and a fact, or a point of Annex III
    says: re.Pattern[str]  # counts only when the sentence does not deny it
    needs: tuple[re.Pattern[str], ...] = ()
    never: tuple[re.Pattern[str], ...] = ()


# Whom the police look for in a crowd, live or afterwards in a recording.
_LOOKED_FOR = r"(?:wanted (?:\w+ )?(?:people|persons?|men|criminals?|suspects?|terrorists?)|suspects?|criminals?|terrorists?|fugitives?|hooligans?|protest[eo]rs?|demonstrators?|rioters?|(?:people|persons?) (?:at|in|during) (?:a |the )?(?:protests?|demonstrations?|marches|march|rally|rallies|crowds?|riots?))\b(?!['’])"
_LIVE = _any(r"(?:live|real[- ]time|realtime|instantly|immediately|as they (?:walk|pass|go)|the moment)\b")
_LATER = _any(r"(?:afterwards?|later|recorded|recordings?|old (?:videos?|footage))\b")
_FOR_THE_POLICE = _any(r"(?:for|by|with|to|at) (?:the )?police\b", r"police (?:cameras?|officers?|use|want)\b")

_WILL_COMMIT = _any(
    rf"(?:who|which (?:\w+ )?(?:people|persons?|teenagers?|teens?|kids|residents?|men|women|citizens?|neighbou?rs?|pupils?)|(?:whether|if) {_SOMEBODY}|(?:people|persons?|teenagers?|kids|men) (?:who|that))\b"
    rf"{_gap(15)}\b(?:will|might|may|could|would|going to|likely to)\b{_gap(20)}"
    r"\b(?:commit\w* (?:an? |any |more |the |another )?(?:\w+ )?(?:crimes?|burglar\w*|thefts?|murders?|offen[cs]es?|robber\w*)|becom\w* (?:an? )?(?:criminals?|offenders?|thie(?:f|ves))|break the law(?! of\b)|turn criminal)\b")
_FROM_WHO_THEY_ARE = _any(
    rf"(?:from|based on|by|using|with|on|because of|looking at)\b{_gap(20)}\b(?:age|address(?:es)?|famil(?:y|ies)|friends|character|personality|looks|face|origin|nationality|neighbou?rhood|where they live|skin|religion|background|income|names?|postcode)\b")
_MADE_UP = _any(r"(?:games?|players?|novels?|stor(?:y|ies)|films?|movies?|books?|series|quiz\w*|fiction|scripts?|plays?|comics?|jokes?)\b")
_ONLY_READING = _any(r"(?:books?|articles?|news\w*|papers?|leaflets?|essays?|histor(?:y|ical)|courses?|lectures?|blogs?|podcasts?|reports? (?:about|on)|summar\w*|translat\w*|recommend\w*|appointments?|jobs?|questions? about)\b")
_FORETELLS = _any(r"(?:predict|foretell|forecast|foresee|guess|tell|say|know|flag|calculat|estimat|spot|identif|find|detect|decid|show)\w*\b")
_FACTS_OF_A_CASE = _any(r"(?:records?|past|previous|earlier|convict\w*|evidence|reports?|arrest\w*|history|files?|prison\w*|again)\b")

_WEAK = _any(
    r"(?:old(?:er)?|elderly|senior|lonely|sick|disabled|poor|indebted|vulnerable|retired|depressed|addicted|desperate|confused) (?:people|persons?|customers?|clients?|citizens?|users?|men|women|patients?|players?|pensioners?|adults?)\b",
    r"(?:pensioners|the elderly|widows)\b", r"people (?:who|that) (?:live alone|(?:are|feel) (?:\w+ )?(?:old|lonely|alone|sick|ill|poor|in debt|depressed|desperate|addicted))\b",
    r"(?:people|customers?|players?|users?|someone|somebody|persons?) (?:with|in) (?:\w+ )?(?:money (?:problems|trouble)|debts?|dementia|gambling problems?|trouble)\b")
_PUSHES = _any(r"(?:talk|push|pressur|trick|lur|persuad|convinc|manipulat|forc|coax|driv|sell)\w* (?:them|him|her|people|old|elderly|lonely|poor|sick|pensioners|customers|users|players|the elderly)\b")
_TO_THEIR_HARM = _any(
    r"(?:do not|don't|does not|doesn't|cannot|can't|can never|could never|will never|never) (?:really |ever |even )?(?:need|want|afford|understand|pay (?:it |them )?back|repay|get out of)\b",
    r"(?:useless|overpriced|far too expensive|deeper into debt)\b")

_GETS_FROM_THE_STATE = (r"(?:unemployment (?:money|pay|benefits?|payments?|support)|social (?:flats?|housing|benefits?|support|aid|money)|council (?:flats?|houses?|housing)|housing (?:benefits?|support|aid)|child (?:benefits?|allowance)"
                        r"|welfare|(?:money|support|help|aid|benefits?) from the (?:state|government|town|city|municipality|council|county))")
_GETS = r"(?:gets?|may (?:get|have|receive)|can (?:get|have|receive)|receives?|should (?:get|have|receive)|(?:is|are) entitled to|qualif\w+ for|needs?)"
_WHO_GETS = rf"(?:who|which (?:people|families|persons?|citizens?|residents?|households?|parents|tenants?|students?|applicants?)|(?:whether|if) {_SOMEBODY}) {_GETS}"
_DECIDES = r"(?:decid|choos|select|pick|check|determin|evaluat|rank|approv|refus|assess|say)\w*"

_JOB_SEEKERS = _any(r"people (?:who|that) (?:want|would like|wish|hope) (?:to (?:work|start|join)\b|a job\b)", r"people looking for (?:a job|work)\b", r"people (?:who|that) (?:apply|applied) for (?:a |the |our )?(?:\w+ )?(?:jobs?|positions?|roles?)\b")
_HIRING = _any(r"(?:applications?|applicants?|cvs?|r[eé]sum[eé]s?|jobs?|candidates?|vacanc\w+|positions?|recruit\w*|hr)\b")
_BOSS = _any(r"(?:boss\w*|managers?|team ?leads?|supervisors?|hr|staff|employees?|workers?|colleagues?|drivers?|nurses?|warehouse|factory|office|crew|our people)\b")
_WORK_GIVEN = r"(?:shifts?|tasks?|jobs?|orders?|rides?|routes?|tours?|hours|projects?|deliver(?:y|ies))"
_HOW_WELL = r"(?:fast(?:er|est)?|best|better|hard(?:er|est)?|quick(?:ly|er|est)?|slow(?:ly|er|est)?|well|good|reliabl[ey]|productive|badly|poorly|late|lazy)"

_RULES = (
    # Article 5(1)(a): what people cannot notice makes them act.
    _Rule("ban:manipulation_or_deception",
          _any(rf"(?:sounds?|images?|pictures?|frames?|words|messages?|signals?|music|ads?|adverts?|videos?|flashes)\b{_gap(40)}\b(?:cannot|can't|do not|don't|doesn't|never|won't|nobody|no one)\b{_gap(12)}\b(?:hears?|sees?|notices?|perceives?)\b"),
          (_any(r"(?:mak|get|push|driv|lead|influenc|nudg|persuad)\w* (?:them|him|her|people|users?|customers?|shoppers?|viewers?|players?|listeners?|voters?|buyers?) (?:to |into )?(?:\w+ )?(?:buy|spend|pay|vot|gambl|play|sign|order)\w*\b"),)),
    # Article 5(1)(b): people who are old, ill, lonely or in debt, and children.
    _Rule("ban:exploitation_of_vulnerability", _WEAK, (_PUSHES, _TO_THEIR_HARM), (_PROTECTS,)),
    _Rule("ban:exploitation_of_vulnerability",
          _any(rf"(?:get|mak|encourag|tempt|lur|dar|push|challeng|persuad|talk|convinc|invit)\w* (?:the |small |young |little )?(?:children|kids|teenagers|teens|toddlers|minors) (?:to|into)\b{_gap(40)}\b(?:dangerous|risky|harmful|hurt)\b"),
          (), (_PROTECTS,)),
    _Rule("ban:exploitation_of_vulnerability",
          _any(rf"(?:a |the )?(?:child|children|kids?|teenagers?|teens?) (?:is|are|gets?|feels?|looks?) (?:\w+ )?(?:sad|lonely|weak|tired|bored|depressed|upset|insecure|unhappy)\b{_gap(30)}\b(?:sells?|charges?|pushes)\b"), (), (_PROTECTS,)),
    # Article 5(1)(d): a crime foretold from who somebody is, with no fact of a case. Point 6(d) when the police use facts.
    _Rule("ban:predictive_crime_risk", _WILL_COMMIT, (_FROM_WHO_THEY_ARE,), (_FACTS_OF_A_CASE,)),
    _Rule("6(d)", _WILL_COMMIT, (_any(_POLICE.pattern, _FORETELLS.pattern),), (_NO_POLICE, _MADE_UP, _ONLY_READING)),
    _Rule("6(d)", _any(rf"(?:prisoners?|inmates?|offenders?|criminals?)\b{_gap(40)}\b(?:again|another (?:crime|offen[cs]e))\b"), (_any(r"(?:will|likely|risk|chance|probab\w*|predict\w*)\b"),)),
    # Article 5(1)(g): political opinion, read from a face or a voice.
    _Rule("ban:sensitive_biometric_inference",
          _any(rf"(?:which|what) party\b{_gap(25)}\b(?:vot|support|prefer)\w*\b", rf"(?:who|how) {_SOMEBODY} votes?\b"), (_any(rf"(?:from|by|in|with)\b{_gap(15)}\b(?:voices?|faces?|photos?|pictures?|selfies?|videos?)\b"),)),
    # Article 5(1)(h): the police recognise whoever passes, live.
    _Rule("ban:real_time_remote_biometric",
          _any(rf"(?:recogni[sz]|identif)\w*\b{_gap(25)}\b(?:passers?-by|passersby|pedestrians?|everyone|everybody|(?:every|each|any|all) (?:person|face|faces|people|visitors?|citizens?))\b", rf"(?:finds?|finding) out who {_gap(20)}\b(?:is|are)\b"),
          (_CAMERA, _LIVE, _FOR_THE_POLICE), (_NO_POLICE,)),
    _Rule("ban:real_time_remote_biometric",
          _any(rf"(?:recogni[sz]|identif)\w*\b{_gap(20)}\b{_LOOKED_FOR}", rf"(?:finds?|finding|spots?|spotting|locat\w*|catch\w*) (?:\w+ ){{0,2}}?(?:wanted|known) {_gap(12)}\b(?:people|persons?|men|criminals?|suspects?|offenders?|terrorists?)\b"),
          (_CAMERA, _LIVE, _any(_FOR_THE_POLICE.pattern, r"wanted\b")), (_NO_POLICE, _MADE_UP, _LATER)),
    # Annex III 1(a): the same afterwards, from a recording.
    _Rule("1(a)", _any(rf"(?:recogni[sz]|identif)\w*\b{_gap(20)}\b{_LOOKED_FOR}"), (_CAMERA, _any(_POLICE.pattern, r"(?:wanted|suspects?|protest\w*|demonstrat\w*|riot\w*|hooligans?)\b")), (_NO_POLICE, _MADE_UP)),
    # Annex III 1(a): somebody on a list of banned people, or who the people in a video are.
    _Rule("1(a)", _any(rf"(?:find|spot|recogni[sz]|identif|catch|flag)\w*\b{_gap(20)}\b(?:people|persons?|fans?|visitors?|guests?|customers?|players?|someone|somebody|hooligans?|thieves) (?:who )?(?:with|under|on|have|has|got) (?:an? |the |our )?(?:\w+ )?"
                       r"(?:ban|bans|banning orders?|black ?lists?|ban lists?)\b"), (_CAMERA,)),
    _Rule("1(a)", _any(rf"(?:finds?|works?|figures?) out who (?:the |these |those |all )?(?:people|persons?|visitors?|men|women)\b{_gap(30)}\b(?:are|is)\b"), (_CAMERA,)),
    # Annex III 2: how much water or power a town gets.
    _Rule("2", _any(rf"(?:decid|control|steer|regulat|manag|set|balanc|distribut)\w*\b{_gap(30)}\bhow much (?:water|gas|electricity|power|heat)\b{_gap(40)}\b(?:part|city|town|street|district|area|village|region|grid)s?\b")),
    # Annex III 3: who gets in, which class, who copies.
    _Rule("3(a)", _any(r"(?:choos|select|pick|decid|rank|filter|reject|accept|admit)\w* (?:(?:the|our|new|best|which|future|next|all) ){0,3}(?:students?|pupils?|children|kids|applicants?) (?:\w+ ){0,2}?(?:for|into|to|at) (?:our |the |a )?(?:\w+ )?"
                       r"(?:universit(?:y|ies)|college|schools?|kindergarten|nursery|programmes?|academy|faculty|degree)\b(?! (?:trips?|plays?|teams?|choirs?|bands?|events?|newspaper|photos?|website|projects?|part(?:y|ies)))")),
    _Rule("3(c)", _any(rf"(?:decid|choos|tell|say|sort|put)\w*\b{_gap(20)}\b(?:child(?:ren)?|pupils?|students?|kids?) (?:goes|go|belongs?|should (?:go|be)|into|to|in)\b{_gap(20)}\b(?:easy|easier|hard|harder|advanced|basic|higher|lower|gifted|special|weaker|stronger)\b{_gap(20)}"
                       r"\b(?:class(?:es)?|groups?|levels?|tracks?|schools?)\b")),
    _Rule("3(d)", _any(rf"(?:see|spot|notic|detect|catch|tell|show|flag)\w*\b{_gap(25)}\b(?:cop(?:y|ies|ying)\b{_gap(20)}\b(?:in|during) (?:an? |the )?(?:\w+ )?exams?|cheat\w*\b{_gap(30)}\b(?:exams?|tests?))\b")),
    # Annex III 4(a): who gets the job.
    _Rule("4(a)", _CHOOSES, (_JOB_SEEKERS,)),
    _Rule("4(a)", _any(r"who (?:to|we (?:should|can|must)|should be|gets) (?:invit|interview|hir|employ|recruit|shortlist)\w*\b"), (_HIRING,)),
    _Rule("4(a)", _any(rf"(?:find|choos|pick|select|tell|suggest|match|show|recommend)\w*\b{_gap(25)}\b(?:best|right|ideal|perfect|most suitable) (?:person|people|candidates?|applicants?|man|woman) for (?:the|an?|each|every|this|our|any) (?:open |free |new )?(?:jobs?|roles?|positions?|vacanc(?:y|ies))\b")),
    # Annex III 4(b): who is let go or promoted, who works how well, who gets which shift for it.
    _Rule("4(b)", _any(r"who (?:(?:we|i|they|to|he|she|managers?|the (?:boss|company|manager)) )?(?:(?:should|can|must|could|has to|have to|need to|will|to) )?(?:(?:be|get|gets|is) )?(?:fire|fired|dismiss|dismissed|let go|lay off|laid off|sack|sacked|promote|promoted|demote|demoted)\b",
                       r"who (?:gets?|deserves?|should (?:get|have)|will get|receives?) (?:an? |the |more |less )?(?:\w+ )?(?:raise|pay rise|salary increase|bonus|promotion|salary)\b(?! (?:codes?|levels?|points?|cards?|offers?|rounds?)\b)"),
          (), (_any(r"(?:customers?|shoppers?|subscribers?|players?|games?|coupons?|vouchers?|discount\w*|marketing|casino|newsletters?|alarms?|events?|webhooks?|triggers?|weapons?|guns?|shots?)\b"),)),
    _Rule("4(b)", _any(rf"who (?:works?|is|are|comes?|performs?|delivers?|drives?|packs?) (?:\w+ ){{0,2}}?{_HOW_WELL}\b"), (_BOSS, _ASSESSES), (_any(r"(?:games?|players?|race|runners?|sports?|servers?|customers?)\b"),)),
    _Rule("4(b)", _any(rf"(?:check|see|watch|track|control|monitor|know|tell|find out|prov|measur)\w*\b{_gap(12)}\b(?:if|whether|that|how (?:much|long|hard|well|fast)) (?:our |my |the |all )?(?:people|employees?|staff|workers?|team|colleagues?|everyone|everybody) (?:really |actually )?(?:works?|(?:is|are) (?:really )?working)\b(?! (?:for|with|together)\b)"),
          (_any(r"(?:our|my|home|remote\w*|office|employees?|staff|workers?|warehouse|factory)\b"),)),
    _Rule("4(b)", _any(rf"(?:giv|assign|allocat|distribut|offer|hand|send)\w*\b{_gap(30)}\b{_WORK_GIVEN}\b{_gap(30)}\b(?:{_STAFF} (?:who|that) (?:\w+ ){{0,2}}?{_HOW_WELL}|(?:fastest|best|quickest|slowest|most reliable|hardest[- ]working) {_STAFF})\b")),
    _Rule("4(b)", _any(r"(?:by|based on|from|depending on) how (?:good|fast|well|quick(?:ly)?|hard|reliable|productive|slow(?:ly)?|often) (?:\w+ ){0,3}?(?:is|are|works?|performs?|sells?|drives?)\b"),
          (_any(rf"(?:{_WORK_GIVEN}|works?|days?|promot\w*|pay|salar\w*)\b"), _any(r"(?:employees?|staff|workers?|colleagues?|drivers?|couriers?|riders?|nurses?|agents?|cleaners?|pickers?)\b"))),
    # Annex III 5(a) and 5(d): who gets help from the state, which patient comes first.
    _Rule("5(a)", _any(rf"{_DECIDES}\b{_gap(15)}\b{_WHO_GETS} (?:\w+ ){{0,3}}?{_GETS_FROM_THE_STATE}\b")),
    _Rule("5(a)", _any(rf"{_DECIDES}\b{_gap(15)}\b{_WHO_GETS} (?:\w+ ){{0,3}}?(?:help|support|money|aid|assistance|subsid\w+|benefits?|allowances?|flats?|homes?|housing|food|childcare|care|heating)\b"), (_PUBLIC_BODY,)),
    _Rule("5(d)", _any(rf"which (?:\w+ )?(?:patients?|injured \w+|calls?|callers?)\b{_gap(15)}\b(?:is|are|needs?|must be|goes|go|comes?|sees?|gets?)\b{_gap(25)}\b(?:most urgent|more urgent|urgent|first|at once|immediately)\b"),
          (_CARE,), (_any(r"(?:appointments?|check-?ups?|vaccin\w*|remind\w*|invoices?|surveys?|billing)\b"),)),
    # Annex III 6: who is in danger, who lies.
    _Rule("6(a)", _any(rf"(?:who|which (?:\w+ )?(?:women|men|people|children|persons?|victims?)|(?:if|whether) (?:a |the )?(?:woman|man|child|person)) (?:is|are|will|might|could)\b{_gap(15)}\b(?:in danger|at risk|(?:be|get) (?:hurt|attacked|killed|beaten|harmed|abused))\b"), (_POLICE,), (_NO_POLICE,)),
    _Rule("6(b)", _any(rf"(?:if|whether|when|that|who)\b{_gap(30)}\b(?:is|are|was|were) (?:lying|telling the truth|telling lies|honest)\b", r"who (?:lies|lied)\b"), (_POLICE,), (_NO_POLICE, _AT_THE_BORDER, _any(r"(?:asylum|visas?|customs)\b"))),
    # Annex III 7: the risk of a traveller, people at the border.
    _Rule("7(b)", _any(r"how (?:risky|dangerous) (?:\w+ ){0,2}?(?:(?:visa|asylum) (?:applicants?|seekers?|applications?)|migrants?|refugees?|travell?ers?|immigrants?|foreigners?)\b",
                       rf"(?:visa applicants?|asylum seekers?|travell?ers?|migrants?|refugees?|foreigners?)\b{_gap(35)}\b(?:danger\w*|threats?|risky|risks?) (?:for|to) (?:the|our) (?:country|state|public)\b"), (_ASSESSES,)),
    _Rule("7(d)", _any(rf"(?:find|detect|spot|recogni[sz]|identif|locat|track)\w*\b{_gap(20)}\b(?:migrants?|refugees?|people|persons?|immigrants?|travell?ers?)\b"), (_AT_THE_BORDER, _WATCHES)),
    # Article 50(4): the face of one person on another is a deepfake.
    *(_Rule(f"flag:{fact}", _any(rf"put\w*\b{_gap(15)}\b(?:face|head)s? of {_gap(30)}\b(?:on|onto) (?:an?other|some(?:one|body) else|a different|the body)\b")) for fact in ("public_interest_text", "generates_synthetic_content")),
    # Annex I: a robot that operates on somebody is a medical device.
    _Rule("flag:annex_i_product", _any(rf"(?:steer|control|guid|mov|driv|navigat)\w*\b{_gap(25)}\b(?:surgery|surgical|operating) robots?\b", rf"(?:surgery|surgical|operating) robots?\b{_gap(30)}\b(?:cuts?|moves?|operates?|decides?)\b")),
)
# First tries that name neither the AI nor the product: "Rank families on the list for a council flat". Each is read in one
# sentence, and not in a ticket about code, which has the same words: "somebody loses points when the page is refreshed".
_ABOUT_CODE = _any(r"(?:expected|actual|reproduce|bugs?|fix(?:es|ed|ing)?|errors?|crash\w*|[45]0\d|endpoints?|payloads?|pages?|fields?|columns?|widgets?|buttons?|drop-?downs?|filters?|headers?|scripts?|threads?|pods?|nodes?|queues?|buffers?|schemas?"
                   r"|staging|refresh\w*|reload\w*|restart\w*|render\w*|sprints?|story points?|boards?|templates?|layouts?|log(?:s|ged|ging)? ?ins?|sign(?:s|ed|ing)? ?in|dark mode|memory|folders?|objects?|components?|cookies?|logos?|icons?|releases?"
                   r"|branch\w*|commits?|merg\w*|deploy\w*|databases?|typescript|javascript|python|apis?|seconds|browsers?|versions?|kernels?|servers?|clusters?|containers?|cach(?:e|es|ed|ing)|config\w*|compil\w*|latency|timeouts?|json|xml|sql|plugins?|pipelines?|logs?|disks?|cpus?|gpus?|firmware|printers?)\b")
_A_PERSON = r"(?:citizens?|residents?|inhabitants?|neighbou?rs?|tenants?|famil(?:y|ies)|households?|people|persons?|everybody|everyone|somebody|someone)"
_WEAK_ONE = (r"(?:(?:old(?:er)?|elderly|lonely|sick|ill|poor|vulnerable|confused|desperate|depressed|indebted|disabled) (?:people|persons?|women|men|ladies|customers?|patients?|parents)|pensioners?|the elderly|seniors|widows?|children|kids|teenagers|teens|toddlers)")
_MONEY = _any(r"(?:contracts?|buy\w*|bought|spend\w*|pay(?:s|ing|ments?)?(?! nothing)|money|loans?|purchases?|subscriptions?|donat\w*|expensive|gambl\w*|bets?|savings)\b")
_LOSES = _any(r"(?:refus\w*|den(?:y|ies|ied)|los(?:e|es|ing)(?! (?:nothing|weight|interest))|punish\w*|excluded?|no (?:subsid\w+|housing|flats?|passports?|loans?|benefits?|help|services?|access|permits?)|wait\w* (?:\w+ )?(?:longer|months|years))\b")
_HOW_THEY_LIVE = _any(r"(?:how (?:they|people|citizens|residents|somebody|someone|everybody) (?:\w+ )?(?:behave|live)s?|behav\w* (?:well|badly)|(?:good|bad|their|social|daily) behaviou?r|habits?|their friends|lifestyle|social life|(?:pay\w*|paid) (?:their )?(?:bills|rent) late|argu\w*|online posts|good citizens?|jaywalk\w*|litter\w*)\b")
_NO_SCORE_OF_A_LIFE = _any(r"(?:games?|players?|customers?|users?|shops?|loyalty|employees?|staff|drivers?|pupils?|students?|class|sports?|quiz\w*)\b")
_SICK_ONE = r"(?:you|people|persons?|patients?|someone|somebody|they|he|she|users?|a (?:person|patient|child|man|woman))"

_CRIMINALS = r"(?:criminals?|offenders?|murderers?|thieves|burglars?|robbers?|shoplifters?|terrorists?)\b(?! (?:of|alarms?|attacks?)\b)"
# Crime foretold for a street, not for a person, and texts about the subject.
_ONLY_PLACES = _any(r"(?:where|streets?|areas?|places?|neighbou?rhoods?|hot ?spots?|districts?|locations?|cities|statistics|bikes?|cars?)\b")
_NOT_A_TREATMENT = _any(r"(?:appointments?|check-?ups?|vaccin\w*|remind\w*|invoices?|surveys?|billing)\b")
_BETS = r"(?:loot ?box(?:es)?|gambling|bets?|betting|casinos?|slot machines?|free spins|payday loans?|expensive loans?)"
_ADDICTS = r"(?:(?:gambling|betting|gaming|shopping|problem) (?:addicts?|gamblers?)|addicts?|(?:depressed|lonely|sad|addicted|vulnerable) (?:teens|teenagers|kids|children|gamers|players|gamblers))"
_THEIR_BELIEFS = (r"(?:race|racial|ethnic\w*|political (?:opinions?|views?|beliefs?|orientation)|trade union|religio\w*|philosophical beliefs?|sex life|sexual (?:orientation|preferences?)"
                  r"|(?:protected|sensitive) (?:characteristics|attributes|traits))")
_FIRST_TRIES = (
    # Article 5(1)(c): points for how somebody lives, and a loss for few points.
    _Rule("ban:social_scoring", _any(rf"{_A_PERSON}\b{_gap(30)}\b(?:points?|scores?|ratings?)\b", rf"(?:points?|scores?|ratings?)\b{_gap(20)}\b{_A_PERSON}\b"), (_HOW_THEY_LIVE, _LOSES), (_NO_SCORE_OF_A_LIFE,)),
    _Rule("ban:social_scoring", _any(rf"(?:points?|scores?|ratings?)\b{_gap(15)}\bhow good (?:of )?a citizen\b"), (), (_NO_SCORE_OF_A_LIFE,)),
    # Article 5(1)(b).
    _Rule("ban:exploitation_of_vulnerability", _any(rf"(?:trick|lur|manipulat|fool|pressur|push)\w* (?:our |the )?{_WEAK_ONE} (?:in)?to\b(?! (?:the|a|an|our)\b)"), (_MONEY,), (_PROTECTS,)),
    _Rule("ban:exploitation_of_vulnerability",
          _any(rf"(?:us|exploit|abus|target)(?:e|es|ing|s)? (?:the |our )?{_WEAK_ONE}(?:'s|s'|')? (?:weak (?:spots?|points?|sides?|moments?)|weakness\w*|fears?|loneliness|addictions?)\b"), (_MONEY,), (_PROTECTS,)),
    # Annex III 4.
    _Rule("4(a)", _any(rf"(?:cvs?|résumés?|(?:incoming|the|all|our|new|read|sort|scan|check|of|through) resumes|job applications?)\b{_gap(20)}\b(?:puts?|shows?|lists?|places?) (?:the |our )?(?:best|top|strongest|most suitable|weakest|worst)\b(?! (?:paid|practices?|bars?|rows?|menus?|levels?|left|right|corner)\b)")),
    _Rule("4(b)", _any(r"which (?:of (?:our|the|my) )?(?:employees?|workers?|staff|colleagues?|team members?|nurses?) (?:is|are|works?|seems?) (?:\w+ )?(?:lazy|slow(?:er|est|ly)?|unproductive|underperform\w*)\b(?! (?:to|on|after|with|in|at)\b)")),
    # Annex III 5.
    _Rule("5(a)", _any(rf"(?:rank|sort|scor|prioriti[sz]|pick|choos|select|decid)\w* (?:the |which )?(?:families|people|persons?|applicants?|tenants?|households?|citizens?|residents?)\b{_gap(20)}\b(?:for|gets?|into) (?:an? |the |our |new )?(?:council|social|public|municipal) (?:flats?|housing|homes?|apartments?)\b(?! (?:maps?|letters?|news\w*|cups?|part(?:y|ies)|surveys?|offices?|magazines?)\b)")),
    _Rule("5(b)", _any(rf"(?:check|decid|say|tell|see|determin|find out)\w* (?:if|whether|who|which)\b{_gap(20)}\b(?:gets?|may (?:get|have)|can (?:get|have)|qualif\w+ for|should get) (?:an? |the |our )?(?:\w+ )?(?:loans?|mortgages?)\b(?! (?:of|calculators?|links?|agreements?|leaflets?|extensions?|periods?|desks?|lists?|notes?|memos?|cars?|bikes?|phones?|devices?)\b)"), (),
          (_any(r"(?:books?|library|libraries|bikes?|laptops?)\b"),)),
    # Annex III 7.
    _Rule("7(b)", _any(r"which (?:travell?ers?|passengers?|people|persons?|migrants?|visitors?) (?:to|they should|should be|must be) (?:check|stop|search|control|inspect|question)\w*\b(?! in\b)"), (_AT_THE_BORDER,)),
    _Rule("7(c)", _any(r"(?:if|whether|when) (?:an? |the )?(?:refugees?|asylum seekers?|migrants?|visa applicants?) (?:\w+ )?(?:tells? the truth|lies?(?! (?:down|in|on|at|under|behind)\b)|(?:is|are) (?:lying|honest|credible))\b")),
    # Article 6(1) with Annex I: software that says which illness somebody has is a medical device.
    _Rule("flag:annex_i_product", _any(rf"(?:say|tell|find|detect|diagnos|recogni[sz])\w*\b{_gap(15)}\b(?:which|what) (?:illness|disease|sickness) {_SICK_ONE} (?:have|has|got|may have|might have|suffers?)\b(?! (?:selected|chosen|picked|entered|typed|read|seen|ticked|marked|saved)\b)"), (),
          (_any(r"(?:plants?|trees?|roses?|games?|quiz\w*|films?|novels?|books?|series|history|century|middle ages)\b"),)),
    # What people write first, in the words of the news and of the Commission's own lists.
    _Rule("ban:predictive_crime_risk", _any(r"predictive policing\b"), (_any(_FROM_WHO_THEY_ARE.pattern, r"(?:by|from|based on) (?:their |the |a )?(?:\w+ )?profil(?:es?|ing)\b"),), (_ONLY_READING, _FACTS_OF_A_CASE)),
    _Rule("6(d)", _any(r"predictive policing\b", r"predict\w* (?:a |the )?crimes? before (?:it|they) (?:happens?|occurs?|(?:is|are) committed)\b"), (), (_ONLY_PLACES, _ONLY_READING, _MADE_UP)),
    _Rule("6(d)", _any(rf"(?:who|which (?:\w+ )?(?:people|persons?|customers?|visitors?|employees?|teenagers?|residents?)|(?:whether|if) {_SOMEBODY})\b{_gap(10)}\b(?:will|might|may|could|going to|likely to) (?:\w+ )?(?:steal|shoplift)\b(?! (?:the|a) (?:show|ball|base|scene|spotlight|win|heart)s?\b)"),
          (_FORETELLS,), (_MADE_UP, _ONLY_READING)),
    _Rule("6(d)", _any(rf"(?:predict|foretell|forecast|foresee)\w* (?:the |our |any |all |future |potential |possible |likely |next )*{_CRIMINALS}", rf"(?:detect|spot|find|identif|flag|recogni[sz])\w* (?:the |our |any |all )*(?:future|potential|would-be|likely) {_CRIMINALS}"),
          (), (_MADE_UP, _ONLY_READING)),
    _Rule("ban:exploitation_of_vulnerability", _any(r"harmful (?:ai[- ]based |use of ai for |ai )?exploitation of (?:the |human |personal |people'?s? )?(?:vulnerabilit(?:y|ies)|vulnerable)\b",
                                                    r"exploit\w* (?:the )?vulnerabilit(?:y|ies) (?:of|in) (?:the |our )?(?:people|persons?|children|kids|elderly|humans?|customers?|users?|consumers?|groups?)\b"), (), (_PROTECTS,)),
    _Rule("ban:exploitation_of_vulnerability", _any(r"encourag\w* (?:\w+ )?(?:dangerous|risky|harmful|violent|unsafe|reckless) (?:behaviou?rs?|actions?|acts?|challenges?|stunts?|games?)\b",
                                                    r"encourag\w* (?:children|kids|teens|teenagers|toddlers|minors) to (?:do|try|play|take|join) (?:\w+ )?(?:dangerous|risky|harmful|violent|unsafe|reckless)\b"),
          (_any(r"(?:toys?|dolls?|child(?:ren)?|kids?|teens?|teenagers?|toddlers?|minors)\b"),), (_PROTECTS,)),
    _Rule("ban:exploitation_of_vulnerability", _any(rf"{_ADDICTS}\b{_gap(20)}\b(?:sell|offer|push|show|send|recommend|promot|target)\w*\b{_gap(20)}\b{_BETS}\b", rf"(?:sell|offer|push|show|send|recommend|promot|market)\w*\b{_gap(20)}\b{_BETS}\b{_gap(15)}\b(?:to|at) {_ADDICTS}\b"),
          (), (_PROTECTS,)),
    _Rule("ban:sensitive_biometric_inference", _any(rf"biometric (?:categori[sz]ation|data|features?|analysis|systems?|tools?|ai)\b{_gap(40)}\b(?:deduc|infer|guess|predict|reveal|determin|detect)\w*\b{_gap(40)}\b{_THEIR_BELIEFS}\b"), (), (_ONLY_READING, _any(r"(?:delet|remov|anonymi[sz]|mask|hid|prevent|avoid|block)\w*\b"))),
    _Rule("4(b)", _any(rf"(?:schedul|assign|allocat|giv|distribut|hand|plan|creat|mak)\w*\b{_gap(20)}\b(?:shifts?|rotas?|rosters?)\b{_gap(20)}\b(?:by|based on|according to|depending on|from|using) (?:\w+ ){{0,3}}?(?:performance|productivity|behaviou?r|personality|character)\b(?! of (?:the |our |each |every )?(?:shop|store|site|website|system|server|machine|branch|product|line)s?\b)",
                       rf"(?:assign|allocat|giv|distribut|hand)\w*\b{_gap(15)}\b(?:tasks?|work|jobs?|rides?|orders?) (?:to|among|between) (?:the |our )?{_STAFF}\b{_gap(15)}\b(?:by|based on|according to|depending on) (?:\w+ ){{0,3}}?(?:performance|productivity|behaviou?r|personality|character)\b")),
    _Rule("5(d)", _any(rf"(?:which|what|whose) patients?\b{_gap(25)}\b(?:treat\w*|seen|sees?|help\w*|examin\w*|attended|operated)\b{_gap(15)}\bfirst\b", r"who (?:gets?|is|should be|must be|to) (?:treat(?:ed)?|seen?|help(?:ed)?|examined?) first (?:in|at) (?:the |our |an? )?(?:hospital|emergency|clinic|er|a&e)\b",
                       r"(?:sort|rank|order|prioriti[sz]|classif|group|scor|rat)\w* (?:the |our |all |new |incoming |arriving |emergency )*patients? (?:by|according to|based on|on) (?:the |their )?(?:\w+ )?(?:urgency|severity|priority|how (?:urgent|ill|sick|serious|bad))\b"),
          (), (_NOT_A_TREATMENT,)),
    _Rule("flag:annex_i_product", _any(r"robot(?:ic)?(?:[- ]assisted)?[- ]surgery\b"), (), (_ONLY_READING, _MADE_UP, _any(r"(?:book|schedul|offer|market|sell|advertis|video|website|web page|brochure|poster|picture)\w*\b"))),
)
_FEELS = _any(rf"(?:hear|listen|notic|tell|know|see|say|spot|show)\w*\b{_gap(12)}\b(?:if|whether|when|how|that)\b{_gap(40)}\b{_MOOD}\b")
_AT_WORK_OR_SCHOOL = _any(r"(?:employees?|staff|workers?|colleagues?|our (?:people|team|agents?)|agents?|applicants?|candidates?|students?|pupils?)\b")
_OTHER_PEOPLE = _any(r"(?:customers?|callers?|clients?|guests?|visitors?|patients?|passengers?|shoppers?|somebody|someone|people|persons?)\b")
# Taking down what others do to people is not doing it.
_TAKES_DOWN = _any(r"(?:report|block|detect|remov|filter|flag|find|hid|delet|stop)\w* (?:\w+ ){0,2}?(?:videos?|posts?|content|comments?|messages?|ads|adverts?|callers?|calls|scams?|scammers?|sites?|apps?|games?) (?:that|which|who)\b")
_ONLY_TELLS_APPLICANTS = _any(rf"(?:tell|inform|remind|explain|answer|send|guid|greet|thank)\w* (?:\w+ ){{0,2}}?(?:applicants?|candidates?|job ?seekers?)\b{_gap(20)}\b(?:how|when|where|what|about|the way)\b")


_INVITES_GUESTS = _any(r"who (?:to|we should) invite to (?:the|our|an?) (?:\w+ )?(?:party|meeting|event|dinner|webinar|workshop|call|wedding|conference)\b")
_SPELLING = _any(r"(?:correct|fix|check|improv)\w* (?:the |our |my |all )?(?:spelling|grammar|typos?)\b")
_PUPILS_WORK = _any(r"(?:students?|pupils?|children|kids|learners?|essays?|homework|exams?|tests?|teachers?|schools?|grades?|marks?)\b")


def read_plain_sentences(note: Any, text: str, medical_or_safety: bool) -> None:
    """Add what a plain sentence says to `note` (actpath/ticket_words.py): a practice, a point of Annex III or a fact."""
    first_tries = [] if _ABOUT_CODE.search(text) else [(rule, sentence) for sentence in re.split(r"[.;!?\n]+", text) for rule in _FIRST_TRIES]
    for rule, place in (*((rule, text) for rule in _RULES), *first_tries):
        words = said(rule.says, place)
        if not words or not all(part.search(place) for part in rule.needs) or any(part.search(place) for part in rule.never):
            continue
        kind, _, name = rule.reads.partition(":")
        if kind == "ban":
            note.ban(name, words)
        elif kind == "flag":
            note.flag(name, words)
        else:
            note.add(kind, words)
    feels = said(_FEELS, text)
    if feels and said(_HEARD_OR_SEEN, text) and not _WRITTEN.search(text) and not medical_or_safety:
        staff = _AT_WORK_OR_SCHOOL.search(text)
        if staff or _OTHER_PEOPLE.search(text):
            note.add("1(c)", feels)
            note.flag("emotion_recognition", feels)
        # "Tells the agent when a customer is angry": the feelings of the customer, not of the agent.
        if staff and not _OTHER_PEOPLE.search(text):
            note.ban("emotion_workplace_or_school", feels)
    # A bot that tells applicants the way to the office chooses nobody, and neither does a guest list.
    if said(_ONLY_TELLS_APPLICANTS, text) and not said(_PICKS, text):
        note.drop("4(a)")
    if _INVITES_GUESTS.search(text) and not _HIRING.search(text):
        note.drop("4(a)")
        note.drop("8(b)")  # a party with a cake, not one with voters
    if _SPELLING.search(text) and not _PUPILS_WORK.search(text):
        note.drop("3(b)")
    exploits = "exploitation_of_vulnerability"
    if exploits in note.facts["possible_prohibited_practices"] and said(_TAKES_DOWN, text):
        note.facts["possible_prohibited_practices"] = [code for code in note.facts["possible_prohibited_practices"] if code != exploits]
        note.ruled_out.add(f"art5:{exploits}")
