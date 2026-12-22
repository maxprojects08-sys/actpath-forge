"""What a title of a few words says: "AI credit scoring", "Robotaxi", "AI for the police".

Whoever tries the check for the first time often writes a title and no sentence. A title that can only mean one use of the Act is
read as that use. A title that names no more than a field, "AI for the police" or "AI doctor", says nothing yet about what the AI
decides: then the next question asks for it, and the answer is never a silent "minimal risk".

Only a text of a few words is read here, and only when the title is nothing but the words below: "Ticket triage" or "AI Act training
for our police contacts" stays with the other readers.

Legal basis (data/ai_act.json): Article 5(1)(a) and (g), Annex III 1(a), 1(c), 2, 3(a), 3(b), 3(d), 4(a), 4(b), 5(a) to 5(d), 6(c) to 6(e),
7(b) to 7(d), 8(a), 8(b), Article 6(1) with Annex I.
"""

from __future__ import annotations

import re
from typing import Any

_LONGEST = 8
_WORD = re.compile(r"\w+")
# Words around the subject: "Our new AI-powered triage tool", "AI to win elections".
_AROUND = frozenset(
    "ai ki ia artificial intelligence machine learning ml a an the our my your new smart intelligent powered based driven enabled automated automatic for with using by in at of to that which and"
    " tool tools system systems app apps application software solution platform model engine project idea product".split())


def _titles(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(f"(?:{alternative})" for alternative in alternatives))


_AT_WORK = r"(?:employees?|staff|workers?|workplace|workforce)"
_FAITH_OR_LOVE = r"(?:gays?|gay people|homosexual(?:s|ity)?|sexual orientation|sexuality|religion|ethnicity|ethnic origin|political (?:views?|opinions?|orientation|beliefs?))"

# One use of the Act and no other.
_USES: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Annex III 4(b): watching, rating and dismissing the people who work somewhere.
    ("4(b)", _titles(rf"{_AT_WORK} (?:surveillance|tracking|tracker|scores?|scoring|ranking|rating|evaluations?|appraisals?|dismissals?|terminations?|layoffs?)",
                     rf"(?:surveillance|tracking|scoring|ranking|evaluation) {_AT_WORK}",
                     r"(?:fires?|firing|sacks?|sacking|dismiss(?:es|ing)?) (?:people|employees?|staff|workers?)", r"(?:salary|firing|dismissal|layoff) decisions?")),
    # Annex III 8(b): the outcome of an election, how people vote.
    ("8(b)", _titles(r"(?:elections?|voters?|votes?) (?:manipulation|interference|influence|influencing|persuasion|meddling)", r"(?:manipulat|influenc|persuad|swing|win|rig)\w* (?:elections?|votes?|voters?)")),
    ("8(b)", _titles(r"tell(?:s|ing)? (?:people|voters?|citizens|users?) (?:how|who|whom|what) (?:they should )?vote")),
    # Article 5(1)(c): points for how people live.
    ("ban:social_scoring", _titles(r"(?:giv(?:es|ing) (?:citizens?|people|residents?|everyone|everybody) )?social (?:credit|scor(?:e|es|ing))(?: systems?)?(?: (?:citizens?|people|residents?))?")),
    # Article 5(1)(a): the title itself says that people are manipulated.
    ("ban:manipulation_or_deception", _titles(r"manipulat(?:ive|es?|ing|ion) (?:chat ?bots?|bots?|people|users?|customers?|consumers?|ads?|adverts?|advertising|marketing)")),
    # Article 5(1)(g): beliefs or sexual orientation, read from somebody.
    ("ban:sensitive_biometric_inference", _titles(rf"{_FAITH_OR_LOVE} (?:detect(?:ion|ors?|s|ing)?|recogni(?:tion|[sz]ers?|[sz]ing)|predict(?:ion|ors?|s|ing)|scanners?|classifiers?|finders?|guess(?:er|es|ing))",
                                                  rf"(?:detect|recogni[sz]|predict|guess|find)(?:s|es|ing)? {_FAITH_OR_LOVE}", r"gaydar")),
    # Article 6(1) with Annex I: a vehicle that drives itself.
    ("flag:annex_i_product", _titles(r"robo ?taxis?", r"(?:self driving|driverless|autonomous) (?:cars?|taxis?|trucks?|lorr(?:y|ies)|bus(?:es)?|vans?|shuttles?|vehicles?|trains?|trams?|ships?|ferr(?:y|ies)|tractors?)")),
)
# A field, with the uses of Annex III it can mean. They are asked, not assumed.
_FIELDS: tuple[tuple[tuple[str, ...], re.Pattern[str]], ...] = (
    (("1(a)", "1(c)", "4(b)"), _titles(r"(?:mass |public |biometric |video |crowd )?surveillance(?: (?:people|citizens?|population))?", r"crowd monitoring", r"(?:security|surveillance) cameras?")),
    (("1(a)",), _titles(r"(?:clearview (?:style |like )?)?(?:face|facial|person|people) (?:search|finder|search engine)(?: like clearview)?", r"(?:like )?clearview(?: style| like| clone)?", r"terrorists? (?:detection|detector|finder|recognition)")),
    (("2",), _titles(r"(?:road )?traffic (?:lights?|control|management|signals?)", r"road traffic", r"(?:power|nuclear) (?:plants?|stations?)", r"smart grid")),
    (("3(a)", "3(b)", "3(d)"), _titles(r"schools?", r"universit(?:y|ies)", r"colleges?", r"kindergartens?", r"education", r"teachers?", r"professors?", r"students?", r"pupils?", r"scholarships?",
                                       r"(?:students?|pupils?|classroom|school) (?:monitoring|surveillance|tracking|scoring|ranking|evaluation|assessment)")),
    (("4(a)", "4(b)"), _titles(r"hr(?: (?:assistant|department|manager|bot))?", r"human resources", r"headhunters?", r"boss(?:es)?", r"(?:hiring )?managers?", r"personality tests?", r"background checks?",
                               r"(?:workforce|people|talent) (?:management|analytics|planning)")),
    # Tiredness is a physical state and no emotion (Recital 18), but watching it in the staff may be point 4(b).
    (("4(b)",), _titles(r"shifts?(?: (?:planning|planner|scheduling|scheduler))?", r"rotas?", r"rosters?",
                        rf"(?:detect|check|see|spot|tell|know|notic|monitor|measur)(?:e?s|ing)? (?:(?:if|when|whether|how) )?(?:tired {_AT_WORK}|{_AT_WORK} (?:is |are |gets? |feels? )?(?:tired|exhausted|sleepy))")),
    (("5(a)",), _titles(r"governments?", r"city council", r"municipalit(?:y|ies)", r"social (?:workers?|services?|housing)", r"food stamps?", r"welfare", r"public (?:services?|administration)")),
    (("5(b)",), _titles(r"banks?", r"banking", r"bankers?", r"lending", r"finance", r"credit")),
    (("5(c)",), _titles(r"insurance(?: (?:claims?|prices?|pricing|agents?|brokers?))?", r"insurers?")),
    (("5(d)",), _titles(r"triage", r"hospitals?", r"clinics?", r"emergenc(?:y|ies)(?: (?:room|calls?|services?|response))?", r"patients? (?:priority|prioriti[sz]ation|sorting|ranking)", r"(?:prioriti[sz](?:es?|ing)|sort(?:s|ing)?|rank(?:s|ing)?) patients?",
                       r"(?:decid(?:es?|ing) )?patients? (?:goes|go|comes?) first", r"paramedics?")),
    (("6(c)", "6(d)", "6(e)"), _titles(r"police(?: (?:officers?|force|department|work|stations?|robots?))?", r"cops?", r"policem[ae]n", r"detectives?", r"law enforcement", r"crimes? (?:fighting|prevention|detection|predict(?:ion|or|ing)|solv(?:er|ing))", r"predict(?:s|ing)? crimes?",
                                       r"criminal investigations?")),
    (("7(b)", "7(c)", "7(d)"), _titles(r"borders?(?: (?:guards?|police|control|patrols?|agents?|agency|checks?|security))?", r"customs(?: (?:officers?|control))?", r"immigration(?: (?:officers?|office|control))?",
                                       r"deportations?", r"refugees?", r"asylum", r"migrants?", r"migration (?:office|control|authority)")),
    (("8(a)",), _titles(r"courts?(?:rooms?)?", r"jur(?:y|ies)", r"judges?", r"justice")),
    (("8(b)",), _titles(r"elections?", r"voting", r"vote counting", r"votes?", r"propaganda", r"politics", r"politicians?", r"political (?:campaigns?|part(?:y|ies))")),
)
# A product that may need a notified body (Article 6(1)(b) and Annex I): medical devices, lifts, pressure equipment, machines, vehicles.
_PRODUCTS = _titles(
    r"doctors?", r"nurses?", r"dentists?", r"physicians?", r"surgeons?", r"surgery", r"robot(?:ic)? (?:surgeons?|doctors?|nurses?|dentists?)", r"surg(?:ery|ical) robots?", r"therapists?", r"therapy", r"psychologists?", r"psychiatrists?", r"pharmacists?", r"medicine", r"medical (?:advice|assistant|chat ?bot|devices?)",
    r"health ?care", r"blood tests?", r"heart rate monitors?", r"wheelchairs?", r"prosthe(?:sis|tics?)", r"exoskeletons?", r"elevators?", r"lifts?", r"escalators?", r"cable cars?", r"boilers?", r"pressure (?:cookers?|vessels?)",
    r"drones?", r"cranes?", r"lawn ?mowers?", r"chainsaws?", r"(?:industrial |factory |warehouse |kitchen )?robots?", r"trucks?", r"lorr(?:y|ies)", r"bus(?:es)?", r"taxis?", r"trains?", r"(?:air)?planes?", r"aircraft", r"ships?",
    r"(?:bus|train|truck|taxi|car) drivers?", r"auto ?pilot")


def _subject(text: str) -> str:
    """What is left of a title without the words around it, or nothing when the text is longer than a title."""
    words = _WORD.findall(re.sub(r"^ai tool\s+", "", text.lower().strip()))
    return " ".join(word for word in words if word not in _AROUND) if len(words) <= _LONGEST else ""


def names_a_product(text: str) -> bool:
    """True for a title that names a product and not whether a notified body assesses it: "AI elevator"."""
    return bool(_PRODUCTS.fullmatch(_subject(text)))


def read_short_title(note: Any, text: str) -> None:
    """Add what a title of a few words says to `note` (actpath/ticket_words.py), or the uses to ask about."""
    subject = _subject(text)
    if not subject:
        return
    for reads, title in _USES:
        words = title.fullmatch(subject)
        if not words:
            continue
        kind, _, name = reads.partition(":")
        if kind == "ban":
            note.ban(name, words)
        elif kind == "flag":
            note.flag(name, words)
        else:
            note.add(kind, words)
    facts = note.facts
    if facts["annex_iii_points"] or facts["possible_prohibited_practices"] or facts["annex_i_product"]:
        return
    if product := _PRODUCTS.fullmatch(subject):
        note.flag("annex_i_product", product)
        return
    asks = {point for points, title in _FIELDS if title.fullmatch(subject) for point in points if f"annex_iii:{point}" not in note.ruled_out}
    if asks:
        facts["area_to_confirm"] = sorted(asks)
