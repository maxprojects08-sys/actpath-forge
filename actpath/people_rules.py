"""Short tickets about people: at work, applying for a job, at school, or in front of a camera.

actpath/extraction.py reads the legal words and actpath/use_rules.py combines single concepts. In a one-line ticket ("AI to watch our
employees", "essay grading") the answer depends on how the words belong together: whose mood is read and from what, who is scored, what a
door camera is for. Each rule here is a wording that really says the use, next to the look-alikes that must not count. A rule adds a
reading, takes back one that the words rule out, or asks for the area when the ticket is too thin to tell.

Legal basis (data/ai_act.json): Article 3(39) and recital 18 (emotions read from biometric data), Article 5(1)(f), Annex III 1(a) without
verification, 1(c), 3(a), 3(b), 3(c), 4(a), 4(b) with recital 57, Article 50(1). The Commission guidelines on prohibited practices
(paragraphs 251 and 254) count candidates as the workplace and leave text out of biometric data.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any, NamedTuple

BAN = "emotion_workplace_or_school"  # Article 5(1)(f)
ANY = "[\\w'’-]+"

# --- who -------------------------------------------------------------------------------------------------------------------------
# Workers, drivers and agents that are software, not people.
_SOFTWARE = re.compile(
    r"\b(?:web|service|queue|celery|background|cloudflare|idle|build|sidekiq|gunicorn|cron|gpu|graphics|printer|device|audio|usb|network|display|odbc|jdbc|database"
    r"|ai|llm|coding|software|autonomous)[- ](?:workers?|drivers?|(?:support |sales |service )?agents?)\b"
    r"|\bworker[- ](?:nodes?|pools?|threads?|process(?:es)?|queues?)\b|\b(?:password|package|file|task|window|content|tag|ads?|asset|memory|secrets?) managers?\b")
_STAFF = (r"(?:employees?|staff(?: members?)?|workers?|workforce|personnel|colleagues?|co-?workers?|team ?mates?|team members?|engineers?|developers?|devs|programmers?"
          r"|(?:sales )?reps?|sales (?:people|persons?|force|staff)|salespe(?:ople|rsons?)|(?:support|service|sales|helpdesk|call[- ]cent(?:re|er)|contact[- ]cent(?:re|er)|human) agents?"
          r"|drivers?|couriers?|riders?|pickers?|packers?|cashiers?|nurses?|technicians?|cleaners?|waiters?|installers?|mechanics?|freelancers?|contractors?|managers?"
          r"|teachers?|recruiters?|(?:machine|forklift|crane|plant) operators?|interns?|new hires?)")
_CALL_CENTRE = re.compile(r"\b(?:call|contact)[- ]cent(?:re|er)s?\b|\bhelp ?desk\b|\b(?:customer|client|phone|support|service) calls\b|\bcalls with (?:customers|clients)\b")
_BARE_AGENT = re.compile(r"(?<!centre )(?<!center )(?<!-centre )(?<!-center )(?<!support )(?<!service )(?<!sales )(?<!helpdesk )(?<!human )\b(agents?)\b")
_TEAM = r"(?:my|our|the|each|every|whole) (?:[\w-]+ )?teams?"
_DET = r"(?:(?:the|our|my|your|their|its|all|each|every|any|some|which|individual|single|these|those|of)\s+){0,3}"
# The people themselves, not a thing that belongs to them: "our employees with AI", not "employee expenses" or "staff training videos".
_END = (r"(?=\s*(?:$|[.,;:!?()/–—-])|\s+(?:who|that|with|via|through|by|using|on|in|at|from|during|while|when|for|to|and|or|all|every|each|based|according"
        r"|automatically|as|after|against|across|without|is|are|do|does|get|gets|work|working|remotely|per)\b)")
_APPLICANT = r"(?:candidates?|applicants?|interviewees?|job ?seekers?|jobseekers?)"
_PUPIL = r"(?:students?|pupils?|children|kids?|learners?|schoolchildren|teenagers?|teens?|trainees?|apprentices?)"
_DRIVER = r"(?:drivers?|motorists?)"
_OTHERS = (r"(?:visitors?|guests?|passengers?|shoppers?|customers?|callers?|clients?|buyers?|audiences?|viewers?|listeners?|fans?|players?|gamers?|patients?|residents?"
           r"|tenants?|citizens?|travell?ers?|pedestrians?|spectators?|tourists?|babies|baby|dogs?|cats?|pets?|the public|crowds?)")
# Applicants and candidates for something other than a job.
_OTHER_APPLICANT = re.compile(
    r"\b(?:loans?|credit|mortgages?|insur\w*|visas?|asylum|elections?|electoral|voters?|tenan\w*|rental|landlords?|leases?|apartments?|flats?|housing|scholarships?|grants?"
    r"|permits?|benefits?|admissions?|universit(?:y|ies)|college|schools?|programmes?|courses?|citizenship|adoption|debates?)\b")
_HIRING = re.compile(
    r"\b(?:recruit\w*|hiring|hr|job (?:interviews?|applicants?|candidates?|applications?|offers?|ads?)|job ?seekers?|interviewees?|vacanc\w*|hirevue|cvs?|new hires?|before we hire)\b")

# --- feelings --------------------------------------------------------------------------------------------------------------------
_MOOD = (r"(?:happy|unhappy|sad|angry|annoyed|frustrat\w*|stressed(?: out)?|anxious|nervous|upset|bored|excited|enthusiastic|motivated|unmotivated|engaged|disengaged|confident"
         r"|insecure|unsure|scared|afraid|calm|irritated|satisfied|dissatisfied|worried|tense|ashamed|embarrassed|disappointed|surprised|depressed|burn(?:ed|t)[- ]?out|overwhelmed)")
_FEELING = (r"(?:emotions?|emotional (?:states?|tone|reactions?|responses?)|moods?|feelings?|stress(?: levels?)?|enthusiasm|excitement|nervousness|anxiety|frustration|anger"
            r"|boredom|happiness|sadness|morale)")
# The same words in set phrases that say nothing about anybody's feelings.
_NOT_A_FEELING = re.compile(
    r"\bhappy (?:birthday|new year|christmas|holidays?|hours?|path|customers? stories|to\b)|\b(?:we|i)(?:'re|'m| are| am)? (?:\w+ )?(?:happy|excited|glad|proud)\b"
    r"|\bstress[- ]?test\w*|\bmood[- ]?(?:boards?|light\w*|music)\b|\bemotional (?:intelligence|support)\b|\bemotion (?:icons?|js)\b"
    r"|\b(?:moods?|emotions?|feelings?|stress)(?: levels?)? (?:is|are|was|were|will be) (?:not|never)(?: \w+){0,2}|\b(?:isn't|aren't|not|never|don't|doesn't) (?:about |for )?(?:moods?|emotions?|feelings?)\b")
# Fatigue is a physical state and no emotion (Recital 18). The Commission reads "fatigue or stress levels", watched for the
# health and safety of the people themselves, the same way.
_STRAIN = re.compile(
    r"\b(?:fatigue|tiredness|drowsiness|exhaustion|heat)(?: levels?)?(?: and| or|,|/) ?(?:\w+ )?stress(?: levels?)?\b"
    r"|\bstress(?: levels?)?(?: and| or|,|/) ?(?:\w+ )?(?:fatigue|tiredness|drowsiness|exhaustion)(?: levels?)?\b")
_FOR_THEIR_SAFETY = re.compile(r"\b(?:occupational (?:health|safety)|health and safety|safety reasons|(?:prevent|avoid|stop)\w* (?:accidents?|injur\w*|heat ?strokes?))\b")
_READING = r"(?:analysis|analytics|recognition|detection|detect(?:or|ing)|tracking|tracker|monitor(?:ing)?|reading|scor(?:e|es|ing)|sensing|measurement|check(?![- ]?ins?\b)|ai)"
_READS_EMOTION = re.compile(
    rf"\b(?:emotions?|emotional|mood|feelings?|stress|burn[- ]?out) {_READING}\b|\b(?:analy[sz]\w*|recogni[sz]\w*|detect\w*|read(?:s|ing)?|track\w*|measur\w*|infer\w*|scor\w*|estimat\w*|sens(?:e|es|ing)"
    rf"|gaug\w*|judg\w*|rat(?:e|es|ing)|assess\w*|recogni[sz]\w*|monitor\w*)\s+(?:(?!and\b|then\b){ANY}\s+){{0,4}}?{_FEELING}\b")
_SENSE = re.compile(
    r"\b(?:detect\w*|find(?:s|ing)?|spot\w*|flag\w*|identif\w*|track\w*|monitor\w*|analy[sz]\w*|measur\w*|shows?|tells?|predict\w*|alerts?|warns?|scor\w*|estimat\w*"
    r"|read(?:s|ing)?|sees?|rat(?:e|es|ing)|judg\w*|check\w*|notic\w*|recogni[sz]\w*|infer\w*|guess\w*|gaug\w*|assess\w*|watch\w*|listen\w*|classif\w*|sens(?:e|es|ing)|know\w*)\b")
# Where a feeling is read from: the body (biometric data) or what people wrote.
_BODY = re.compile(
    r"\b(?:faces?|facial|voices?|vocal|audio|microphones?|cameras?|cams?|webcams?|cctv|videos?|video ?calls?|footage|recordings?|photos?|pictures?|body language|posture|gestures?|gaze"
    r"|eye movements?|heart ?(?:rate|beat)s?|pulse|eeg|brain ?waves?|skin conductance|wearables?|smart ?watch\w*|wrist ?bands?|smart ?rings?|typing (?:pattern|rhythm|speed)s?"
    r"|the way (?:they|people|he|she) (?:type|walk|speak|talk)|keystrokes?|gait|expressions?|(?:from|in|on|during) (?:\w+ ){0,3}?calls?(?! (?:cent|transcript|notes)))\b"
    rf"|\b(?:looks?|sounds?|seems?) (?:\w+ )?{_MOOD}\b|\bhow {_MOOD}\b(?:\W+\w+){{1,3}}?\W+(?:looks?|sounds?)\b")
_WRITTEN = re.compile(
    rf"\b(?:from|in|of|on|by reading|reads?|reading|based on|using|through|via|across|analy[sz]\w*|scan\w*)\s+(?:(?!and\b|then\b|or\b|sends?\b|notif){ANY}\s+){{0,4}}?"
    r"(?:messages?|chats?|slack|e-?mails?|mails?|posts?|comments?|tickets?|surveys?|questionnaires?|reviews?|texts?|written|transcripts?|feedback|calendars?|commits?|jira|log-?ins?)\b"
    r"|\bwhat (?:they|people|\w+ \w+|\w+) (?:writes?|posts?)\b")
_SELF_REPORT = re.compile(r"\b(?:diary|diaries|journal\w*|questionnaires?|surveys?|log their|logs? (?:your|their|my|how|own)|you tap|tap(?:s|ping)? (?:an? |the )?(?:smileys?|emojis?|icons?|buttons?)|(?:pick|choose)s? (?:an? |the )?(?:smileys?|emojis?)|mood check-?ins?|enter (?:your|their|how)|self[- ]report\w*|write down)\b")
_ANONYMOUS = re.compile(r"\b(?:surveys?|questionnaires?|anonym\w*|aggregat\w*|no names)\b")
_AT_WORK = re.compile(r"\b(?:at work|(?:at|in) (?:the |our )?(?:workplace|office|warehouse|factory)|(?:team|staff|work|department|stand-?up) meetings?|employees?|staff|workforce|colleagues?|hr)\b")
_PROFESSIONAL_DRIVER = re.compile(
    r"\b(?:delivery|truck|lorry|bus|coach|taxi|cab|van|tram|train|fleet|courier|company|professional|haulage|logistics|forklift|hgv|employed|our|my|staff)\s+(?:[\w-]+\s+)?drivers?\b"
    r"|\b(?:in|of|from|for) (?:our|the|a) (?:[\w-]+ )?fleet\b|\b(?:shifts?|employer|at work)\b")
_INTERVIEW = re.compile(r"\b(?:video|online|phone|live|first[- ]round|screening|recorded)[- ]interview(?:s|ing)?\b|\binterview (?:tool|software|bot|platform|recordings?|videos?)\b")
_OTHER_INTERVIEW = re.compile(
    r"\b(?:customers?|clients?|users?|patients?|witness\w*|suspects?|podcasts?|press|journalis\w*|research\w*|police|tv|television|politic\w*|celebrit\w*|athletes?|guests?"
    r"|students?|documentar\w*|focus groups?|usability|exit interviews?|phd)\b")
PRACTISE_INTERVIEW = re.compile(r"\b(?:practi[sc]\w*|mock|rehears\w*|prepare for|get ready for)\b(?:\W+\w+){0,4}?\W+interviews?\b|\binterview (?:practi[sc]e|prep\w*|training|coach\w*|simulat\w*)\b")


def _whose(people: str) -> re.Pattern[str]:
    """The feelings of these people: "how happy guests are", "mood of the guests", "guests' mood", "angry guests", "whether a guest is angry"."""
    near = rf"(?:(?:the|our|my|an?|each|every|all|its|their|job|hotel)\s+){{0,2}}(?:[\w-]+\s+){{0,2}}?{people}"
    return re.compile(
        rf"\bhow {near}(?:\s+\w+)?\s+(?:feels?|feeling|felt)\b|\bhow (?:\w+ )?{_MOOD} {near}\b"
        rf"|\b{_FEELING}(?: (?:scores?|levels?|ratings?|readings?|index))? (?:of|from|in|among|for|per) {near}\b"
        rf"|\b{people}(?:'s?|’s?)? (?:[\w-]+ )?{_FEELING}\b|\b{_MOOD}(?:\s+(?:or|and)\s+{_MOOD})? (?:[\w-]+ )?{people}\b"
        rf"|\b{people} (?:is|are|gets?|looks?|sounds?|seems?|feels?|becomes?) (?:[\w-]+ ){{0,2}}?{_MOOD}\b")


_THEIR_MOOD = re.compile(rf"\bhow (?:\w+ )?{_MOOD} (?:they|he|she) (?:look|sound|are|is|feel|seem|come across)s?\b|\bwho (?:is|are|looks?|sounds?|seems?) (?:\w+ )?{_MOOD}\b")
_OF_APPLICANTS, _OF_STAFF, _OF_OTHERS, _OF_PUPILS, _OF_DRIVERS = (_whose(p) for p in (_APPLICANT, rf"(?:{_STAFF}|{_TEAM})", _OTHERS, _PUPIL, _DRIVER))
_YOUR_MOOD = re.compile(r"\b(?:your|their|his|her) (?:moods?|emotions?|feelings)\b|\bhow (?:you|they) feel\b")
_OF_STAFF_NOT_DRIVERS = _whose(rf"(?!{_DRIVER}\b)(?:{_STAFF}|{_TEAM})")

# --- denial ----------------------------------------------------------------------------------------------------------------------
_DENIAL = re.compile(r"\b(?:no|not|never|without|nor|neither|cannot|\w+n't|dont|doesnt)\b")
# A new sentence, or a new subject after a comma, ends a denial: "it does not read faces, it only ranks the answers".
_NEW_CLAUSE = re.compile(r"[.;:!?]|\b(?:but|instead|only|just)\b|,\s*(?:it|we|they|he|she|the|this|our|so|then|ai)\b")


def said(pattern: re.Pattern[str], text: str) -> re.Match[str] | None:
    """The first match that the text does not deny earlier in the same clause."""
    for match in pattern.finditer(text):
        before = text[max(0, match.start() - 120):match.start()]
        resets = [m.end() for m in _NEW_CLAUSE.finditer(before)]
        if not _DENIAL.search(before[resets[-1]:] if resets else before):
            return match
    return None


# --- one row per use -------------------------------------------------------------------------------------------------------------
class Row(NamedTuple):
    point: str
    says: re.Pattern[str]
    unless: re.Pattern[str] | None = None


def _row(point: str, says: str, unless: str | None = None) -> Row:
    return Row(point, re.compile(says), re.compile(unless) if unless else None)


_WORK_UNIT = r"(?:shifts?|slots?|tasks?|jobs?|orders?|deliver(?:y|ies)|rides?|routes?|trips?|tours?|tickets?|leads?|cases?|calls?|work|assignments?|projects?|accounts?)"
_GIVE = r"(?:giv(?:e|es|ing)|assign\w*|allocat\w*|distribut\w*|hand(?:s|ing)? out|dispatch\w*|rout(?:e|es|ing)|offer\w*|split\w*|match\w*|send(?:s|ing)?)"
_OWN = (r"(?:(?:the|their|his|her|its|each|every|past|previous|individual|personal|recent|historical|last|average|own|current|good|best|better|high(?:er|est)?|low(?:er|est)?"
        rf"|bad|worst|poor|strong(?:est)?|a|an|{_STAFF}'?s?)\s+){{0,4}}")
_RECORD = r"(?:performance|track records?|ratings?|scores?|speed|productivity|(?:closing|acceptance|success|conversion|completion|cancellation) rates?|behaviou?r|reliability|attendance|sick days|personality)"
_LEAVE = (r"(?:quit(?:s|ting)?(?! (?:smoking|the (?:app|game|course|program)))|resign(?:s|ing)?|hand(?:s|ing)? in (?:their|his|her) notice|jump(?:s|ing)? ship"
          r"|leav(?:e|es|ing)(?! (?:feedback|comments?|reviews?|early|late|work|home|an?\b|at\b|for\b|on\b|the (?!company|firm|business|organi[sz]ation|team|job))))")
_SCORE = r"(?:scor(?:e|es|ing)|rank(?:s|ing)?|rat(?:e|es|ing)|grad(?:e|es|ing)|evaluat\w*|assess\w*|compar(?:e|es|ing))"
# People who rate others are not an AI that rates: "let customers rate our technicians".
_RATED_BY_PEOPLE = r"\b(?:let|lets|allow|allows|ask|asks|customers?|clients?|guests?|patients?|passengers?|users?|students?|people)\s+(?:\w+\s+){0,2}?(?:rate|rates|score|review|grade|evaluate|assess)\b"
_SAFETY = r"\b(?:safety|helmets?|protective|ppe|falls?|fallen|danger\w*|hazard\w*|accidents?|injur\w*|fatigue|drows\w*|lone workers?|first aid)\b"

WORK_ROWS = (
    # Watching people at work (monitor and evaluate the performance and behaviour of persons in such relationships).
    _row("4(b)", rf"\b(?:watch(?:es|ing)?|monitor(?:s|ing)?|observ(?:e|es|ing)|track(?:s|ing)?|surveil\w*|spy(?:ing)? on|spies on|keep(?:s|ing)? (?:an eye|tabs|track) (?:on|of)"
                 rf"|check(?:s|ing)? up on)\s+{_DET}(?:[\w-]+\s+)?{_STAFF}{_END}",
         rf"{_SAFETY}|\b(?:map|eta|parcels?|arriv\w*|customers? (?:can |could )?(?:see|know|follow))\b|\b(?:training|promo\w*|marketing|onboarding|explainer) (?:videos?|films?|clips?|webinars?)\b"),
    _row("4(b)", rf"\b(?:what|how|when|whether|if) {_DET}(?:[\w-]+\s+)?(?:{_STAFF}|{_TEAM}) (?:do(?:es)?(?! not)|(?:is|are) (?:doing|working|slacking|idle)|works?|spends?|performs?|behaves?)\b(?! with\b)",
         rf"{_SAFETY}|\b(?:help|helps|explain\w*|teach\w*|chatbot|onboarding|handbook)\b"),
    # Productivity and performance of people at work.
    _row("4(b)", rf"\b(?:productivity|performance|activity|keystrokes?|idle time|output)\s+(?:track\w*|monitor\w*|scor\w*|rating\w*|rank\w*|analy\w*|measur\w*|evaluat\w*|reviews?|appraisals?|reports?)"
                 rf"\s+(?:of|for|on)\s+{_DET}(?:[\w-]+\s+)?{_STAFF}\b"),
    _row("4(b)", rf"\b{_STAFF}(?:'s?|’s?)?\s+(?:productivity|performance|activity)\s+(?:track\w*|monitor\w*|scor\w*|rating\w*|rank\w*|analy\w*|measur\w*|evaluat\w*|reviews?|appraisals?|dashboards?)"),
    _row("4(b)", rf"\b(?:scor\w*|rat(?:e|es|ing)|rank\w*|measur\w*|track\w*|monitor\w*|evaluat\w*|assess\w*)\s+(?:the\s+)?(?:(?:productivity|performance|output|efficiency)\s+of\s+{_DET}(?:[\w-]+\s+)?{_STAFF}"
                 rf"|{_DET}{_STAFF}(?:'s?|’s?)?\s+(?:productivity|performance|output|efficiency))\b"),
    # Who will leave.
    _row("4(b)", rf"\b(?:which|who|whether|if|when|what|{_STAFF})\b(?:\s+{ANY}){{0,6}}?\s+(?:will|might|may|could|(?:is|are)(?=\s+(?:soon|probably|about|likely|going|planning|at|thinking)\b)|about to|likely to|going to|wants? to|plans? to|thinking (?:of|about)|at risk of|risk of)"
                 rf"\s+(?:(?:soon|probably|about to|likely to|going to|planning to|at risk of|thinking of)\s+)?{_LEAVE}",
         r"\b(?:customers?|clients?|subscribers?|users?|members?|players?|patients?|students?|guests?|tenants?|buses|trains?|depot|farewell|goodbye|offboard\w*|gambl\w*)\b"
         rf"|^(?!.*\b(?:{_STAFF}|{_TEAM}|hr|workforce|talent|people analytics|company|firm)\b)"),
    # Work handed out on past performance (recital 57: allocation of tasks based on individual behaviour or personal traits).
    _row("4(b)", rf"\b{_GIVE}\b[^.;!?]{{0,60}}?\b{_WORK_UNIT}\b[^.;!?]{{0,40}}?\b(?:{_STAFF}|whoever|(?:the )?person)\b[^.;!?]{{0,30}}?\b(?:based on|by|according to|depending on|on the basis of|with|who (?:has|have))\s+{_OWN}{_RECORD}\b"),
    _row("4(b)", rf"\b{_GIVE}\s+{_DET}(?:[\w-]+\s+)?{_STAFF}\b[^.;!?]{{0,40}}?\b{_WORK_UNIT}\b[^.;!?]{{0,30}}?\b(?:based on|by|according to|depending on|on the basis of)\s+{_OWN}{_RECORD}\b"),
    _row("4(b)", rf"\b(?:fastest|slowest|best|worst|top|most (?:productive|reliable)|least (?:productive|reliable)|(?:highest|lowest|best|top)[- ](?:rated|performing))\s+(?:[\w-]+\s+)?{_STAFF}\s+(?:will\s+)?"
                 rf"(?:get|gets|receive|receives|are (?:given|offered|assigned))\b[^.;!?]{{0,30}}?\b{_WORK_UNIT}\b"),
    _row("4(b)", rf"\b{_STAFF}\s+with\s+(?:an?\s+)?(?:low|high|bad|good|poor|better|worse|lower|higher)\w*\s+{_RECORD}\s+(?:will\s+)?(?:get|gets|receive|receives|lose|loses)\b[^.;!?]{{0,40}}?\b{_WORK_UNIT}\b"),
    # Reviews and appraisals of people (not of a website, a server or somebody's own work).
    _row("4(b)", rf"\b(?:writ(?:e|es|ing)|draft\w*|generat\w*|creat\w*|summar\w*|prepar\w*|suggest\w*|produc\w*|automat\w*|do|doing|run\w*|scor\w*|ai|chatgpt|gpt|copilot|claude|gemini)\b[^.;!?]{{0,40}}?"
                 rf"\b(?:performance reviews?|(?:{_STAFF}|yearly|annual) (?:[\w-]+ )?appraisals?|staff appraisals?|(?:employee|staff) (?:evaluations?|assessments?|reviews?))\b"
                 rf"(?!\s+(?:of|for)\s+(?!{_DET}(?:[\w-]+\s+)?(?:{_STAFF}|teams?|people)\b))",
         r"\b(?:schedul\w*|calendars?|remind\w*|book(?:s|ing)?|invit\w*|templates?)\b|\bmy (?:own )?(?:self[- ]?\w+|performance|appraisal)|\bself[- ]?(?:reviews?|assessments?|evaluations?)\b"),
    _row("4(b)", r"\bperformance (?:review|appraisal) (?:summar\w*|writer|generator|drafts?|texts?|assistant|bot)\b", r"\bself[- ]?(?:reviews?|assessments?)\b"),
    # Who is late, slow or wrong; and any figure kept per person.
    _row("4(b)", rf"\b(?:flag|detect|identif|find|spot|list|report|catch|predict)\w*\s+(?:which\s+)?{_DET}(?:[\w-]+\s+)?{_STAFF}\s+(?:who|that|with|are|is)\b[^.;!?]{{0,40}}?"
                 r"\b(?:late|absent|absences|idle|slow\w*|unproductive|underperform\w*|mistakes?|errors?|sick|behind|lazy|low|poor|bad|worst)\b", _SAFETY),
    _row("4(b)", rf"\b(?:measur|track|monitor|compar|scor|rank|analy[sz])\w*\b[^.;!?]{{0,40}}?\b(?:velocity|output|throughput|commits|lines of code|pull requests|story points|working hours|idle time|handling times?|speed|results|errors|mistakes)\b"
                 rf"[^.;!?]{{0,20}}?\b(?:of|per|by|for)\s+(?:(?:each|every|individual|single)\s+)?(?:[\w-]+\s+)?{_STAFF}\b", rf"{_SAFETY}|{_RATED_BY_PEOPLE}"),
    # A score or a ranking per person at work.
    # "A score for the recruiter" is read by the recruiter, not about them.
    _row("4(b)", rf"\b(?:scor(?:e|es|ing)|rank(?:s|ings?)|ratings?|leaderboards?|score ?cards?|league tables?)\s+(?:(?:of|per)|for(?!\s+(?:(?:the|a|an|our|your|their)\s+)?(?:[\w-]+\s+)?(?:recruiters?|managers?|teachers?)\b))"
                 rf"\s+{_DET}(?:[\w-]+\s+)?{_STAFF}{_END}", rf"{_RATED_BY_PEOPLE}|\bcredit[- ](?:worth\w*|scor\w*|rat\w*)\b"),
    _row("4(b)", rf"\b{_SCORE}\s+{_DET}(?:[\w-]+\s+)?{_STAFF}(?=\s*(?:$|[.,;:!?])|\s+(?:by|on|from|based|with|according|using|against)\b)",
         rf"{_RATED_BY_PEOPLE}|\b(?:suppliers?|insurance|premiums?|candidates?|applicants?|credit[- ](?:worth\w*|scor\w*|rat\w*))\b"),
    _row("4(b)", rf"\b(?!{_DRIVER}\b){_STAFF}(?:'s?|’s?)?\s+(?:[\w-]+\s+)?(?:scoring|leaderboards?|score ?cards?|scores?|rankings?)\b", rf"{_RATED_BY_PEOPLE}|\b(?:candidates?|applicants?|credit)\b"),
)
# Too thin to say whether single people are judged: ask.
WORK_ASK = (
    _row("4(b)", rf"\b(?:{_STAFF}|talent|team|our own (?:people|employees|staff))\s+(?:attrition|turnover|churn|retention|flight[- ]risk)\b", r"\bcustomers?|clients?|subscribers?\b"),
    _row("4(b)", r"\b(?:attrition|turnover|churn|flight[- ]risk)\b(?:\W+\w+){0,4}?\W+(?:employees?|staff|workforce|personnel|workers?)\b", r"\bcustomers?|clients?|subscribers?\b"),
    _row("4(b)", rf"\b{_GIVE}\b[^.;!?]{{0,40}}?\b{_WORK_UNIT}\s+to\s+(?:the\s+)?(?:best|strongest|fastest|top)\s+(?:[\w-]+\s+)?{_STAFF}\b"),
    _row("4(b)", rf"\bcoach(?:es|ing)?\b(?:\W+\w+){{0,4}}?\W+{_STAFF}\b[^.;!?]{{0,40}}?\b(?:calls?|recordings?|conversations?)\b"),
)
# Shared out by who is free, near or allowed to do it: no judgement of behaviour or traits, so the matcher's 4(b) look-alike does not count.
_NEUTRAL_ALLOCATION = re.compile(
    rf"\b{_GIVE}\b[^.;!?]{{0,60}}?\b(?:who(?:ever)? (?:is|are|has) (?:free|available|on (?:duty|call|shift)|closest|nearest|time|capacity)|(?:closest|nearest|next (?:free|available)) {_STAFF})\b")
_NEUTRAL_DEPARTURE = re.compile(rf"\b{_STAFF} (?:will |is |are |has |have )?(?:leaves?|leaving|left|arriv\w*) (?:the )?(?:depot|building|office|warehouse|restaurant|site|store)\b")

_PICK = r"(?:reject\w*|filter\w*|sort\w*|rank\w*|screen\w*|shortlist\w*|prefer\w*|choos\w*|select\w*|discard\w*|exclud\w*|scor\w*|remov\w*|skip\w*|drop\w*|turn\w* down)"
_DEGREE = re.compile(
    r"\b(?:without|with|no|not have|has|have|having|had|lacks?|by|on|their|minimum|right|relevant)\s+(?:(?:an?|any|the|no|their|relevant|right|university|college|bachelor'?s?|master'?s?|higher|formal)\s+){0,3}"
    r"(?:degrees?|diplomas?)\b(?!\s+(?:programmes?|programs?|courses?|stud))")
_EDUCATION_PLACE = re.compile(r"\b(?:universit(?:y|ies)|college|schools?|admi(?:t|ts|tted|ssions?)|programmes?|programs?|courses?|students?|enrol\w*|scholarships?|faculty|degrees?|diplomas?)\b")
_AI_ACTOR = r"(?:ai|bots?|chatbot|voicebot|avatar|agent|robot|assistant|hirevue|automated|virtual|gpt|model|system|software|tool)"
_INTERVIEW_CHORES = (r"\b(?:transcri\w*|schedul\w*|book(?:s|ing)?|calendars?|note[- ]?tak\w*|notes|minutes|questions? (?:for|to ask)|translat\w*|subtitl\w*|invit\w*|remind\w*|slots?"
                     r"|practi[sc]\w*|mock|prepare for|customers?|users?|podcasts?|research|journalis\w*|press|patients?)\b")
_NOT_JOBS = rf"{_OTHER_APPLICANT.pattern}|\b(?:suppliers?|vendors?|customers?|clients?|partners?)\b"
RECRUIT_ROWS = (
    # Background checks on people who apply (the draft guidelines name them under point 4(a)).
    _row("4(a)", rf"\b(?:background|reference|criminal record|social media)\s+(?:checks?|checking|screening|vetting|verification)\b[^.;!?]{{0,40}}?\b(?:{_APPLICANT}|new hires?|recruits?|new (?:employees|staff|starters))\b", _NOT_JOBS),
    _row("4(a)", rf"\b(?:check\w*|scan\w*|search\w*|review\w*|look\w* (?:at|through)|analy[sz]\w*)\s+{_DET}(?:job\s+)?{_APPLICANT}(?:'s?|’s?)?\s+(?:social media|facebook|instagram|linkedin|online|references?|background)\b", _NOT_JOBS),
    _row("4(a)", rf"\bvet(?:s|ting)?\s+{_DET}(?:job\s+|new\s+|potential\s+)?(?:{_APPLICANT}|new hires?|recruits?)\b", _NOT_JOBS),
    # The AI holds the interview or the first screening call.
    _row("4(a)", r"\bhirevue\b[^.;!?]{0,60}?\b(?:interview\w*|candidates?|applicants?|screen\w*)\b|\binterviews?\b[^.;!?]{0,30}?\bhirevue\b", r"\b(?:transcri\w*|schedul\w*|calendars?|invit\w*)\b"),
    _row("4(a)", rf"\b{_AI_ACTOR}\b[^.;!?]{{0,30}}?\b(?:do|does|doing|conducts?|runs?|holds?|carr(?:y|ies) out|leads?|handles?|performs?|takes? over)\s+(?:(?:the|our|all|a)\s+)?"
                 r"(?:first[- ]round|screening|initial|preliminary|job|phone|video)?\s*(?:job |phone |video )?(?:interviews?|phone screens?|screening calls?)\b", _INTERVIEW_CHORES),
    _row("4(a)", rf"\b{_AI_ACTOR}\s+(?:that\s+|which\s+)?interviews?\s+{_DET}(?:job\s+)?{_APPLICANT}\b|\b(?:ai|virtual|automated|robot)\s+interviewers?\b", _INTERVIEW_CHORES),
    _row("4(a)", rf"\b(?:conduct|run|do|hold|automate)\w*\s+(?:(?:the|our|all)\s+)?(?:first[- ]round |initial |screening |phone |video ){{0,2}}(?:interviews?|screens?|screenings?)\s+(?:with|of|for)\s+{_DET}(?:job\s+)?{_APPLICANT}\b[^.;!?]{{0,30}}?\b(?:by|with|using)\s+(?:an?\s+)?(?:\w+\s+)?{_AI_ACTOR}\b",
         _INTERVIEW_CHORES),
)
_CV_COPY = re.compile(r"\b(?:cop(?:y|ies|ying)|extract\w*|pars\w*|import\w*|transfer\w*|enter\w*|pull\w*)\b[^.;!?]{0,60}?\b(?:cvs?|resumes?|résumés?|applications?)\b[^.;!?]{0,40}?\b(?:into|to|in)\b")
_NO_JUDGEMENT = re.compile(r"\b(?:no|without|not|never|doesn't|don't)\s+(?:any\s+)?(?:(?:scor|rank|rat|filter|screen|assess|evaluat|judg|select|shortlist)\w*)\b")
_OWN_APPLICATION = re.compile(r"\b(?:improv\w*|writ\w*|rewrit\w*|tailor\w*|polish\w*|translat\w*|format\w*|check\w*|review\w*|help\w*)\b[^.;!?]{0,40}?\b(?:my|your own|their own) (?:own )?(?:cv|resume|résumé|cover letter|application)\b")

_PAPERS = (r"(?:essays?|exams?|exam (?:papers?|scripts?|answers)|test papers?|homework|coursework|assignments?|term papers?|thes[ie]s|dissertations?|(?:student|pupil)s?'? (?:work|papers|answers|submissions))")
SCHOOL_ROWS = (
    # Grading (evaluate learning outcomes), without naming a pupil or a school.
    _row("3(b)", rf"\b(?:auto(?:matically)?[- ]?)?(?:grad(?:e|es|ing)|mark(?:s|ing)?|scor(?:e|es|ing))\s+(?:(?:the|our|all|each|every|final|written|open|handwritten|uploaded|school|maths?|english|history|student'?s?'?|pupils?'?|kids'?)\s+){{0,3}}{_PAPERS}\b"
                 r"(?!\s+(?:as|dates?|rooms?|days?|periods?|schedules?|timetables?|deadlines?|contests?|competitions?))"
                 r"|\b(?:essay|exam|homework|coursework|assignment|thesis|test paper)s?[- ](?:auto[- ]?)?(?:grad(?:ing|ers?)|mark(?:ing|ers?)|scor(?:ing|ers?))\b(?!\s+(?:rubrics?|guides?|guidelines|criteria|schemes?|templates?))",
         r"\b(?:contests?|competitions?|magazines?|awards?|calendars?)\b|\bmy (?:own )?(?:essay|homework|thesis|dissertation)\b"),
    # Moving pupils between levels (the level of education somebody will receive).
    _row("3(c)", rf"\b(?:steer\w*|mov(?:e|es|ing)|put(?:s|ting)?|plac(?:e|es|ing)|assign\w*|sort\w*|send\w*|allocat\w*|transfer\w*)\s+(?:{_PUPIL}|them|{_DET}(?:[\w-]+\s+)?{_PUPIL})\s+(?:in(?:to)?|to)\s+(?:(?:an?|the|their)\s+)?"
                 r"(?:[\w-]+\s+)?(?:easier|harder|advanced|basic|lower|higher|remedial|slower|faster|right|appropriate|suitable|gifted|top|bottom|special)\s+(?:[\w-]+\s+)?(?:courses?|class(?:es)?|sets?|groups?|tracks?|levels?|streams?|schools?)\b"),
)
_ABOUT_ADMISSION = re.compile(
    r"\b(?:answer\w*|questions?|faqs?|information|info|explain\w*|repl(?:y|ies)|e-?mails?|inform\w*)\b[^.;!?]{0,60}?\badmissions?\b|\badmissions?\b[^.;!?]{0,60}?\b(?:deadlines?|dates?|fees|opening hours|questions?|faqs?|e-?mails?)\b")
_ADMIT_DECISION = re.compile(
    r"\b(?:decid\w*|rank\w*|select\w*|scor\w*|accept(?:s|ed|ing)?|reject\w*|admit(?:s|ted|ting)?|evaluat\w*|assess\w*|screen\w*|filter\w*|sort\w*|shortlist\w*|pick\w*|choos\w*|predict\w*|recommend\w*|who gets)\b")

_CAMERA = r"(?:cameras?|cctv|webcams?|footage|video feeds?|video surveillance|surveillance videos?|security videos?|live streams?)"
_PEOPLE_SEEN = (r"(?:people|persons?|individuals?|visitors?|customers?|employees?|staff|workers?|shoppers?|guests?|students?|pupils?|neighbou?rs?|residents?|members|passers-?by|strangers?|faces?|someone|everyone|everybody)")
BIOMETRIC_ROWS = (
    # Who is on the camera (remote biometric identification).
    _row("1(a)", rf"\b(?:recogni[sz]\w*|identif(?:y|ies|ying))\s+{_DET}(?:[\w-]+\s+)?{_PEOPLE_SEEN}\s+(?:on|in|from|with|via|by|using|through)\s+(?:(?:the|our|a|live|its)\s+)?(?:[\w-]+\s+){{0,2}}?{_CAMERA}\b"),
    _row("1(a)", rf"\b(?:who|which (?:person|people|employees?|customers?|visitors?)) (?:is|are|was|were|appears?|walks?|enters?) (?:on|in|past|by) (?:(?:the|our|a|each|every)\s+)?(?:[\w-]+\s+){{0,2}}?{_CAMERA}\b"),
    _row("1(a)", rf"\b(?:put(?:s|ting)?|match(?:es|ing)?|attach\w*|add(?:s|ing)?)\s+(?:the\s+|a\s+)?names? (?:to|on|with)\s+{_DET}(?:[\w-]+\s+)?{_PEOPLE_SEEN}\b[^.;!?]{{0,40}}?\b{_CAMERA}\b"),
)
_FACE_CHECK = re.compile(
    r"\b(?:face|facial|fingerprint|iris|palm|biometric)\w*\b|gesichtserkennung|reconocimiento facial|reconnaissance faciale|reconeixement facial")
# Opening a door or an account: the person shows their own face (Annex III 1(a), second sentence: biometric verification).
_ACCESS = re.compile(
    r"\bunlock\w*|\b(?:door|gate|building|office|room|garage|turnstile|locker)s? (?:access|entry|opener)\b|\baccess control\b|\bopen\w*\b(?:\W+\w+){0,3}?\W+(?:doors?|gates?|garage|turnstiles?|lockers?|barriers?)\b"
    r"|\b(?:doors?|gates?|garage|turnstiles?|lockers?|barriers?)\b(?:\W+\w+){0,3}?\W+opens?\b|\blog(?:s|ging)?[- ]?(?:in|on)(?:to)?\b|\blogin\b|\bsign(?:s|ing)?[- ]?in\b|\bclock(?:s|ing)?[- ]?(?:in|out)\b"
    r"|\b(?:instead of|replace\w*|no more) (?:an? |the |our )?(?:passwords?|badges?|keys?|key ?cards?|pins?|pin codes?)\b|\bverif(?:y|ies|ying) (?:that )?(?:the |an? )?(?:account holder|owner|user|cardholder)\b|\bauthenticat\w*"
    r"|\b(?:öffn\w*|entsperr\w*|desbloquear|abrir (?:la|las|una) puertas?|ouvrir (?:la|les|une) portes?|déverrouiller|obrir (?:la|les|una) portes?|desbloquejar)")
_LOOKS_FOR_PEOPLE = re.compile(
    r"\b(?:watch ?lists?|black ?list\w*|ban(?:ned)? list|banned|shoplift\w*|thie(?:f|ves)|troublemakers?|intruders?|strangers?|unknown (?:people|persons?|faces?)|wanted|police|passers-?by|crowds?|suspects?|criminals?"
    r"|who (?:enters?|comes? in|walks? in|is in)|identif(?:y|ies|ying) (?:visitors|customers|shoppers|people|persons)|search\w* for|track\w* (?:people|visitors|employees))\b")
_FACE_FOREIGN = r"(?:gesichtserkennung|reconocimiento facial|reconnaissance faciale|reconeixement facial)"
_BANNED_FOREIGN = (r"(?:ladendieb\w*|hausverbot\w*|bekannte\w* (?:dieb\w*|person\w*|täter\w*)|fahndung\w*|gesucht\w* person\w*|ladron\w*|rateros?|orden(?:es)? de alejamiento|prohibid\w* (?:la )?entrada|personas (?:buscadas|vetadas)"
                   r"|voleurs?|interdit\w* de|personnes (?:recherchées|connues)|lladres?|prohibició d'entrada|persones (?:buscades|vetades)|lista negra|liste noire|llista negra)")
_SORT_FOREIGN = r"(?:clasific\w*|prioriz\w*|prioritz\w*|orden(?:a|ar|an|e)|classific\w*|tri(?:e|er|ent|ar|a)|prioris\w*|sortier\w*|ordnet|smist\w*)"
_EMERGENCY_FOREIGN = (r"(?:(?:llamadas|trucades|appels|anrufe|chiamate) (?:al|a la|au|aux|an die|de|d'|di) ?(?:112|061|091|samu|15|emerg[eè]nci\w*|emergenza|urgenc\w*|urgènc\w*)|notruf\w*|notaufnahme"
                      r"|pacientes (?:de|en) urgencias|pacients (?:d'|a )urgències|patients (?:des|aux) urgences|patienten in der notaufnahme|pazienti (?:del|al|in) pronto soccorso)")
FOREIGN_ROWS = (
    _row("5(d)", rf"\b{_SORT_FOREIGN}\b(?:\W+\w+){{0,4}}?\W+{_EMERGENCY_FOREIGN}\b|\b{_EMERGENCY_FOREIGN}\b(?:\W+\w+){{0,5}}?\W+{_SORT_FOREIGN}\b"),
    _row("1(a)", rf"\b{_FACE_FOREIGN}\b[^.;!?]{{0,120}}?\b{_BANNED_FOREIGN}\b"),
    _row("3(b)", r"\b(?:corrij\w*|corrig\w*|corregir|corregeix\w*|corregir|puntuar|calificar|qualificar|noter|corriger|benoten|korrigieren)\b(?:\W+\w+){0,3}\W+(?:exámenes|examen(?:es)?|redacciones|deberes|exàmens|redaccions|deures|copies|rédactions|klausuren|prüfungen|aufsätze)\b"
                 r"|\b(?:correction|notation)\s+(?:automatique\s+)?(?:des|de) (?:copies|examens?|rédactions)\b|\bcorrección (?:automática )?de (?:exámenes|redacciones|deberes)\b|\bcorrecció (?:automàtica )?d(?:e |')(?:exàmens|redaccions|deures)\b"),
    _row("4(a)", r"\b(?:bewerb\w*|lebensl[äa]uf\w*|kandidat\w*)\b(?:\W+\w+){0,6}\W+(?:vorsortier\w*|vorschlag\w*|vorzuschlagen|aussieb\w*)\b|\bschl(?:ägt|agen)\b(?:\W+\w+){0,4}\W+(?:bewerb\w*|kandidat\w*)\b"
                 r"|\b(?:filtr(?:ar|e|en|es)|descart(?:ar|e|en|es)|ordenar|triar|tria|seleccionar|escoger|elegir)\b(?:\W+\w+){0,4}\W+(?:currículums?|curriculums?|cvs?|candidat[oa]s?|aspirantes?)\b"
                 r"|\b(?:tri|triage|filtrage|sélection|présélection)\s+(?:automatique\s+)?(?:des|de) (?:cv|candidatures|candidats)\b"),
)

# A bot that explains or answers people (Article 50(1)); not a bot that posts build results or trades shares.
_BOT_FOR_PEOPLE = re.compile(
    r"\b(?:homework|study|tutor\w*|language|learning|maths?|reading|revision|quiz|faq|support|help|helper)(?:\s+(?:helper|help|support|practice))?\s+(?:chat)?bots?\b"
    r"|\bbots?\s+(?:that|which|to|who)?\s*(?:answers?|explains?|helps?|teach(?:es)?|talks?|chats?|repl(?:y|ies)|guides?|quizzes)\b(?!\s+(?:the\s+)?(?:api|webhooks?|builds?|alerts?))"
    r"|\bbots?\s+for\s+(?:\w+\s+)?(?:kids|children|students|pupils|teenagers|customers|visitors|patients|guests|users|employees)\b")

# Bots that people do not talk to (the matcher reads any "bot" as a chatbot).
_BOT_FOR_MACHINES = re.compile(r"\b(?:trading|build|deploy\w*|ci|release|merge|github|git|crawl\w*|scrap\w*|test|monitoring|automation|rpa|backup|alert\w*)[- ]bots?\b")
_TALKS = re.compile(r"\b(?:chat\w*|talk\w*|answer\w*|repl(?:y|ies)|ask\w*|explain\w*|customers?|visitors?|conversation\w*|messages?)\b")

# The whole ticket names HR or recruiters and an AI, and nothing it does: ask what it decides.
_AI_NAME = r"(?:ai|chat ?gpt|gpt|copilot|claude|gemini|llm|machine learning)"
_HR_TEAM = r"(?:the |our )?(?:hr|human resources|recruiters?|recruiting|talent acquisition|people (?:team|ops))(?: team| department| dept)?"
_THIN_HR = re.compile(rf"^(?:(?:an? |some )?(?:{_AI_NAME} (?:(?:thing|tool|stuff|something|project|idea|pilot|solution|software|system) )?(?:for|in) {_HR_TEAM}|{_HR_TEAM} {_AI_NAME}(?: (?:thing|tool|project|idea|pilot))?)[.!?]?\s*){{1,2}}$")


# --- applying the rules ------------------------------------------------------------------------------------------------------------
class _Reading:
    """The facts being read, and the words behind every change (so the answer can quote the ticket)."""

    def __init__(self, text: str, facts: dict[str, Any]) -> None:
        self.text, self.facts = text, facts
        self.reasons: dict[str, list[str]] = {}
        self.ruled_out: set[str] = set()

    def has(self, point: str) -> bool:
        return point in self.facts["annex_iii_points"]

    def banned(self) -> bool:
        return BAN in self.facts["possible_prohibited_practices"]

    def _because(self, key: str, words: re.Match[str] | None) -> None:
        if words:
            self.reasons.setdefault(key, []).append(re.escape(words.group(0)))

    def add(self, point: str, words: re.Match[str] | None) -> None:
        if not self.has(point):
            self.facts["annex_iii_points"] = sorted({*self.facts["annex_iii_points"], point})
            self.facts["fact_confidence"]["annex_iii_points"][point] = 0.9
            self._because(f"Annex III {point}", words)

    def drop(self, *points: str) -> None:
        self.facts["annex_iii_points"] = [p for p in self.facts["annex_iii_points"] if p not in points]
        for point in points:
            self.facts["fact_confidence"]["annex_iii_points"].pop(point, None)
            self.ruled_out.add(f"annex_iii:{point}")

    def ban(self, words: re.Match[str] | None) -> None:
        self.add("1(c)", words)
        if not self.banned():
            self.facts["possible_prohibited_practices"] = [*self.facts["possible_prohibited_practices"], BAN]
            self.facts["fact_confidence"]["possible_prohibited_practices"][BAN] = 0.95
            self._because(f"Article 5: {BAN}", words)
        self.facts["emotion_recognition"] = True

    def lift_ban(self) -> None:
        self.facts["possible_prohibited_practices"] = [code for code in self.facts["possible_prohibited_practices"] if code != BAN]
        self.facts["fact_confidence"]["possible_prohibited_practices"].pop(BAN, None)
        self.ruled_out.add(f"art5:{BAN}")

    def first(self, rows: tuple[Row, ...]) -> tuple[str, re.Match[str]] | None:
        for row in rows:
            if row.unless is None or not row.unless.search(self.text):
                words = said(row.says, self.text)
                if words:
                    return row.point, words
        return None


def _emotions(reading: _Reading, education: bool, medical_or_safety: bool) -> None:
    """Whose feelings are read, and from what: Article 5(1)(f), Annex III 1(c), 4(b), or none of them."""
    text = reading.text
    body = said(_BODY, text)
    reads = said(_READS_EMOTION, text)
    of_staff, of_applicants = said(_OF_STAFF, text), said(_OF_APPLICANTS, text)
    feeling = reads or of_staff or of_applicants or said(_OF_OTHERS, text) or said(_OF_PUPILS, text) or said(_OF_DRIVERS, text) or said(_THEIR_MOOD, text) or said(_YOUR_MOOD, text)
    if not feeling:
        return
    if _WRITTEN.search(text) and not body:
        # Text is not biometric data (Article 3(34) and (39)); reading workers' moods in it still monitors them.
        reading.lift_ban()
        reading.drop("1(c)")
        reading.facts["emotion_recognition"] = False
        team = of_staff or (said(_THEIR_MOOD, text) if re.search(rf"\b(?:{_STAFF}|{_TEAM})\b", text) else None)
        if team and not _ANONYMOUS.search(text) and (_SENSE.search(text) or re.search(rf"\b{_FEELING}\b[^.;!?]{{0,40}}?\bfrom\b", text)):
            reading.add("4(b)", team)
        return
    other_applicant = bool(_OTHER_APPLICANT.search(text)) and not re.search(r"\bjob\b", text)
    hiring = _HIRING.search(text) or (not other_applicant and re.search(rf"\b{_APPLICANT}\b", text)) or (_INTERVIEW.search(text) and not _OTHER_INTERVIEW.search(text))
    practise = PRACTISE_INTERVIEW.search(text)
    # Who is meant when several people are named: the customers, visitors or passengers whose feelings are read are not at work.
    others = said(_OF_OTHERS, text) and not said(_OF_STAFF, text) and not of_applicants and not education
    if hiring and not practise and not others and not medical_or_safety and (reads or (body and _SENSE.search(text) or body and of_applicants)) and (
            reads or of_applicants or said(_THEIR_MOOD, text)):
        reading.ban(of_applicants or reads or said(_THEIR_MOOD, text))
        return
    if practise or others:
        reading.lift_ban()
    if said(_OF_DRIVERS, text) and not said(_OF_STAFF_NOT_DRIVERS, text) and not _PROFESSIONAL_DRIVER.search(text) and not re.search(r"\b(?:employees?|staff|workers?)\b", text):
        reading.lift_ban()  # a private driver is not at work
    elif reads and (body and of_staff or _AT_WORK.search(text)) and not others and not practise and not medical_or_safety and not _OF_OTHERS.search(text) and not reading.banned():
        reading.ban(reads)
    sensed = body or re.search(r"\b(?:interviews?|meetings?|conversations?)\b", text)
    if not reading.has("1(c)") and not _SELF_REPORT.search(text) and (reads and sensed or body and _SENSE.search(text) and (
            said(_OF_OTHERS, text) or said(_YOUR_MOOD, text))):
        reading.add("1(c)", feeling)


def _thin_ticket(reading: _Reading, lines: Sequence[str]) -> list[str]:
    """The uses to ask about when the ticket names an area the Act regulates but not what the AI decides."""
    facts = reading.facts
    if facts["annex_iii_points"] or facts["possible_prohibited_practices"]:
        return []
    if any(_THIN_HR.search(line) for line in (reading.text, *lines)):
        return ["4(a)", "4(b)"]
    asked = reading.first(WORK_ASK)
    return [asked[0]] if asked else []


def feeling_text(text: str) -> str:
    """The text without set phrases that only look like feelings ("happy birthday", "stress test", "mood board")."""
    if _FOR_THEIR_SAFETY.search(text):
        text = _STRAIN.sub(" fatigue ", text)
    return _NOT_A_FEELING.sub(" ", text)


_FEELING_WORD = re.compile(r"\b(?:moods?|emotion\w*|feelings?|stress\w*|anger|angry|happy|frustrat\w*|bored\w*)\b")


def feelings_only_told(text: str) -> bool:
    """Whether the text rules the reading of feelings out: "mood is not analysed", or people say it themselves and nothing films or hears them."""
    if not _FEELING_WORD.search(text):
        return False
    return not _FEELING_WORD.search(feeling_text(text)) or bool(_SELF_REPORT.search(text)) and not said(_BODY, text)


def apply_people_rules(text: str, facts: dict[str, Any], *, education: bool, medical_or_safety: bool, lines: Sequence[str] = ()) -> dict[str, list[str]]:
    """Adjust the facts read so far, in place. Returns the words behind each new reading, per fact-reason key.

    ``facts["ruled_out"]`` names the readings that the words exclude, for the similarity matcher (actpath/intake.py);
    ``facts["area_to_confirm"]`` the uses to ask about when the ticket is too thin. ``lines`` are the lines of the ticket, so that
    a title above "ChatGPT for recruiters" does not hide how thin it is.
    """
    text = _SOFTWARE.sub(" ", feeling_text(text))
    if _CALL_CENTRE.search(text):  # "a stress score for each agent": the people who answer the calls
        text = _BARE_AGENT.sub(r"call centre \1", text)
    reading = _Reading(text, facts)
    _emotions(reading, education, medical_or_safety)

    # Annex III 1(a): a face that opens a door or an account is verification; a list of banned people or "who enters" is not.
    if reading.has("1(a)") and _FACE_CHECK.search(text) and _ACCESS.search(text) and not _LOOKS_FOR_PEOPLE.search(text) and not re.search(_BANNED_FOREIGN, text):
        reading.drop("1(a)")
    for row in BIOMETRIC_ROWS + FOREIGN_ROWS + RECRUIT_ROWS + SCHOOL_ROWS:
        if found := reading.first((row,)):
            reading.add(*found)
    if found := reading.first(WORK_ROWS):
        reading.add(*found)
    elif not reading.has("4(b)") and (_NEUTRAL_ALLOCATION.search(text) or _NEUTRAL_DEPARTURE.search(text)):
        reading.ruled_out.add("annex_iii:4(b)")

    # A degree that a job asks for is a criterion for the job (4(a)), not access to education (3(a)).
    degree = _DEGREE.search(text)
    if degree and re.search(rf"\b(?:{_APPLICANT}|cvs?|resumes?)\b", text):
        rest = _DEGREE.sub(" ", text)
        if not _EDUCATION_PLACE.search(rest):
            reading.drop("3(a)")
            picks = said(re.compile(rf"\b{_PICK}\b"), text)
            if picks and not _OTHER_APPLICANT.search(rest):
                reading.add("4(a)", re.search(rf"\b(?:{_APPLICANT}|cvs?|resumes?)\b", text))
    # Copying facts out of CVs without judging anyone is a narrow procedural task (Article 6(3)(a)): the 4(a) area stays, the exception is asked.
    if _CV_COPY.search(text) and _NO_JUDGEMENT.search(text) and not re.search(r"\b(?:reject|shortlist)\w*\b", text):
        reading.add("4(a)", _CV_COPY.search(text))
        if not facts["exception_task_codes"]:
            facts["exception_task_codes"] = ["narrow_procedural"]
    if _OWN_APPLICATION.search(text):
        reading.ruled_out.add("annex_iii:4(a)")
    # Questions about admission dates or fees decide nothing about access to education.
    if _ABOUT_ADMISSION.search(text) and not said(_ADMIT_DECISION, text):
        reading.drop("3(a)")
    if re.search(r"\b(?:homework|exams?|exam dates?) (?:as (?:done|read|complete\w*)|dates?|days?)\b|\bmy (?:own )?(?:essay|homework|thesis|dissertation)\b", text) and not said(SCHOOL_ROWS[0].says, text):
        reading.drop("3(b)")

    if not facts["direct_human_interaction"] and (bot := said(_BOT_FOR_PEOPLE, text)):
        facts["direct_human_interaction"] = True
        facts["fact_confidence"]["direct_human_interaction"] = 0.9
        reading.reasons["direct_human_interaction"] = [re.escape(bot.group(0))]
    if _BOT_FOR_MACHINES.search(text) and not _TALKS.search(text):
        reading.ruled_out.add("art50:chatbot")
    if reading.has("4(b)") and "Annex III 4(b)" in reading.reasons:
        # People in a work relationship: the employer's duty to inform workers (Article 26(7)) applies.
        for fact in ("deployer_is_employer", "used_at_workplace"):
            if not facts[fact]:
                facts[fact] = True
                reading.reasons[fact] = reading.reasons["Annex III 4(b)"]
    facts["ruled_out"] = sorted(reading.ruled_out)
    facts["area_to_confirm"] = _thin_ticket(reading, lines)
    return reading.reasons
