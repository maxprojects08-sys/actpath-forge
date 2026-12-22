"""What people type into the box, short and badly written: "my ai fires people", "robot judge that sends ppl to prison".

It runs after actpath/plain_sentences.py and reads only short texts (up to 40 words), so a real ticket never meets these rules. Each rule names
the use that the Act names: who gets a job, who passes the year, who gets out of the queue for a bed in intensive care.

Legal basis (data/ai_act.json): Article 5(1)(b), (c), (d), (f) and (g), Annex III 1(a), 1(c), 2, 3(a) to (d), 4(a), 4(b), 5(a), 5(b), 5(d), 6(a), 7(c),
7(d), 8(a), Article 6(1) with Annex I (medical devices).
"""

from __future__ import annotations

import re
from typing import Any, NamedTuple

from actpath.people_rules import said


def _any(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(rf"\b(?:{alternative})" for alternative in alternatives))


class _Rule(NamedTuple):
    reads: str  # "ban:" and a practice, "flag:" and a fact, or a point of Annex III
    says: re.Pattern[str]  # counts only when the sentence does not deny it
    needs: tuple[re.Pattern[str], ...] = ()
    never: tuple[re.Pattern[str], ...] = ()


_NEAR = r"[^.;!?\n]{0,30}?"
_STAFF = r"(?:employees?|workers?|staff|colleagues?|co-?workers?|drivers?|couriers?|riders?|waiters?|waitress(?:es)?|cleaners?|cashiers?|cooks?|freelancers?|bar ?staff)"
_STAFF_ES = r"(?:emplead[oa]s?|trabajador(?:es|as|a)?|camarer[oa]s?|empleats?|empleades?|treballador(?:s|es|a)?|cambrer(?:s|es|a)?|riders?|repartidor(?:es|s)?|plantilla)"
_PUPILS = r"(?:students?|pupils?|kids|children|toddlers|classmates|class)"
_PUPILS_ES = r"(?:alumn[oae]s?|estudiant[es]*|niñ[oa]s|nens|nenes)"
# People who can defend themselves less (Article 5(1)(b)): their age, a disability, or a hard social or economic situation.
_WEAKER = (r"(?:(?:lonely|old|older|elderly|vulnerable|poor|jobless|unemployed|homeless|disabled|sick|depressed|desperate|broke|indebted|retired|young|small) (?:people|persons?|ppl|adults?|men|women|ladies|folks|patients|workers?)|the elderly|pensioners?|seniors?|grand(?:mas?|pas?|mothers?|parents)|grannies|widows?|(?:school ?)?(?:kids|children)|"
           r"teens|teenagers|pupils|\d+[- ]years?[- ]olds?|addicts|gamblers|people (?:in debt|with (?:dementia|debts?|learning disabilities|an? addiction)))")
_SOFTWARE = _any(
    r"(?:photos?|pictures?|background|discord|games?|gaming|server|forum|spam\w*|events?|triggers?|webhooks?|alerts?|cron|batch|queue|print|build|deploy\w*|pipelines?|unit tests?|login|import|export|template|pdf|quiz(?:zes)?|toy story|movies?|novels?|windows \d+|in windows|graphics|firmware)\b")
_FEELS = r"(?:angry|sad|stress(?!\w* (?:cracks?|fractures?|tests?|testing|corrosion))\w*|bored|unhappy|happy(?! (?:birthday|hours?|new year|christmas|holidays?|ending|with)\b)|nervous|upset|depress\w*|crying|cry|in a bad mood|feels? (?:down|low|blue)|joy|boredom|anger|sadness|confusion|frustrat\w*|annoyed|anxious|trist\w*|enfada\w*|estres\w*|avorrit\w*|aburrid\w*|nervios\w*|content[oa]s?|feli[çc]\w*)"
_SENSES = _any(r"(?:cameras?|c[aà]mera|c[aá]maras?|camara|webcams?|faces?|voices?|headbands?|wearables?|smart ?watch(?:es)?|watch(?:es)?|looks? (?:at|into|if|whether)|sees?|listens?|detects?|measures?|mesures?|mira|cares?|caras?|veus?|voz|ve si|veu si|vigila)\b")
_WORK_OR_SCHOOL = _any(
    rf"(?:boss|manager|meetings?|at work|employees?|workers?|staff|colleagues?|co-?workers?|waiters?|cashiers?|cleaners?|{_STAFF_ES}|students?|pupils?|toddlers|kindergarten|nursery|schools?|classrooms?|{_PUPILS_ES}|clase|classe|cole|escola|escuela|feina|trabajo)\b")

_RULES = (
    # Annex III 4(a): who gets the job.
    _Rule("4(a)", _any(
        r"(?:picks?|chooses?|decides|selects?|says|tells?(?: me| us)?) who (?:gets? (?:the |a |this )?jobs?(?! of\b)|(?:we|i|to|you) (?:should )?(?:hire|employ|interview))\b",
        r"(?:bins?|throws? (?:away|out)|rejects?|dumps?|trash(?:es)?)\b[^.;!?\n]{0,40}?\b(?:cvs?|resumes?|for (?:the |a )?jobs?)\b", r"(?:cvs?|resumes?)\b[^.;!?\n]{0,25}?\b(?:bins?|throws?|rejects?)\b",
        r"(?:ai|bot|it|tool|app|system) (?:do(?:es)?n'?t|never|won'?t) (?:hire|employ|interview)\b", r"(?:cv|resume)s? (?:scann?ers?|screeners?|checkers?|rankers?|filters?)\b", r"hirr?ing (?:bot|ai|robot|agent|assistant)\b",
        r"(?:ranks?|scores?|rates?)\b[^.;!?\n]{0,25}?\bfreelancers?\b", r"freelancers?\b[^.;!?\n]{0,25}?\b(?:ranks?|scores?|rates?)\b", r"a (?:quien|qui|quién) (?:contratar|contractar|contrato|contracto|contratamos|contractem)\b"), (),
          (_SOFTWARE, _any(r"(?:my own (?:cv|resume)|write my (?:cv|resume)|after (?:\w+ )?(?:days|weeks|months|years)|credit|loans?|banks?|mortgages?)\b"))),
    # Annex III 4(b): who is fired, paid, promoted or watched.
    _Rule("4(b)", _any(
        rf"(?:fires?|firing|sacks?|sacking|lays? off|dismiss(?:es)?) (?:\w+ ){{0,3}}?(?:people|ppl|somebody|someone|{_STAFF})\b(?! up\b)", rf"(?:kicks? out|gets? rid of) (?:\w+ ){{0,3}}?{_STAFF}\b", rf"(?:despid[ea]n?|acomiad[ae]n?) {_NEAR}\b(?:gente|gent|{_STAFF_ES})\b",
        r"slackers?\b", r"when i(?:'m| am) slacking\b", r"who (?:worked|works|work) (?:less|least|slow\w*|harder|hardest)\b", rf"how many \w+ (?:each|every)(?: \w+)? (?:guys?|person|one|{_STAFF}) (?:packs?|picks?|sells?|handles?|makes?|delivers?|does)\b",
        rf"how (?:many times|often|long) (?:\w+ ){{0,2}}?{_STAFF} (?:goes?|are|is|sit|take|leave)\b", rf"keystrokes (?:of|from) (?:\w+ ){{0,2}}?{_STAFF}\b", rf"{_STAFF} (?:when|if) they (?:are|come|arrive) (?:late|slow|lazy)\b",
        rf"(?:if|when|whether|that) (?:\w+ ){{0,2}}?{_STAFF} (?:are |is )?(?:lies?|lying|lazy|late|slacking|sleeping|slow)\b", rf"black ?list of (?:\w+ )?{_STAFF}\b",
        rf"(?:sets?|decid\w+|picks?|fix(?:es)?) (?:the )?(?:salary|salaries|pay|wages?|bonus(?:es)?) (?:of|for) (?:\w+ ){{0,2}}?{_STAFF}\b", rf"promotes? (?:people|{_STAFF})\b(?!['’]s| on\b)", r"(?:quien|quién|qui) cobra (?:m[aá]s|menos|menys|m[eé]s)\b",
        rf"(?:punt[uú]a|avalua|evalua|evalúa|ranks?|rates?|scores?) (?:\w+ ){{0,2}}?(?:{_STAFF}|{_STAFF_ES})\b(?! (?:canteen|room|part(?:y|ies)|food|meals?|menu|lunch\w*|ideas?|wiki|portal|training|surveys?)\b)", rf"(?:espi[ae]n?) (?:\w+ ){{0,2}}?{_STAFF_ES}\b", rf"(?:pedidos|comandes|turnos|torns|tareas|tasques)\b{_NEAR}\b{_STAFF_ES}\b{_NEAR}\b(?:segun|según|segons)\b"),
          (), (_SOFTWARE, _any(r"(?:customers?|clients?|guests?|tips?|credit|loans?|banks?|mortgages?|uber|taxi|formula|f1|racing|races?|tv|shows?|contests?|competitions?|football|league|fantasy|tournaments?)\b"))),
    _Rule("4(b)", _any(
        rf"(?:reads?|listens? to|goes through|records?|spies on)\b (?:my |our |the |all |all my )?{_STAFF}(?:'s?|s')? (?:private |phone |work |personal )?(?:e-?mails?|mails?|messages?|whatsapps?|chats?|(?:phone )?calls?)\b",
        rf"(?:llegeix|llegeixen|lee|leen|revisa|escolta|escucha)\b{_NEAR}\b(?:correus?|correos?|missatges|mensajes|trucades|llamadas)\b{_NEAR}\b{_STAFF_ES}\b"), (), (_any(r"(?:phishing|spam|malware|virus|signatures?|translat\w*|out loud|customers?)\b"),)),
    # Annex III 3: who gets in, the marks, the level and the exam.
    _Rule("3(a)", _any(
        r"(?:rejects?|accepts?|sorts?|ranks?|reads?|scores?)\b[^.;!?\n]{0,25}?\bappl?ications? (?:for|to) (?:our |the |a |my )?(?:masters?|phd|uni\w*|schools?|college|degree|course|kindergarten|nursery)\b",
        r"(?:decid\w+|says?|picks?|choos\w+) (?:if|who|which \w+) (?:you |we |they |he |she )?(?:can |may )?(?:go|goes|gets?|enters?|get) (?:in |into |to |in to )?(?:the |a |our )?(?:uni|university|college|(?:private |good |best )?schools?)\b",
        rf"interviews? (?:the )?{_PUPILS} (?:that|who) want to (?:enter|join|get into|come to)\b", rf"(?:elige|escoge|decide|decideix|escull|tria) (?:qu[eé]|quins?|quines) {_PUPILS_ES} (?:entran|entren|entra)\b", rf"(?:elige|escoge|decide|decideix|escull|tria) (?:qu[eé]|quin|quina) {_PUPILS_ES} (?:entra|entren|entran) (?:a la|al|en el|en la)\b")),
    _Rule("3(b)", _any(
        r"(?:decid\w+|says?|tells?(?: me| us)?|picks?|choos\w+) (?:who|if|which) (?:\w+ ){0,2}?(?:pass(?:es)?|fails?|repeats?) (?:the |a |this )?(?:year|class|course|exam|grade|subject)\b", r"fails (?:the |my )?(?:students?|pupils?|kids) (?:that|who|if|when|for)\b",
        rf"(?:writes?|gives?|puts?|sets?|does|makes?|decid\w+) (?:the |my |our |their |all )?(?:grades?|marks?) (?:of|to|for|on|in) (?:\w+ ){{0,3}}?(?:{_PUPILS}|report cards?|homework|exams?|essays?|tests?)\b", rf"(?:pone|posa|da|dona) (?:las|les) (?:notas|notes) (?:de|als|a los|dels) (?:\w+ )?{_PUPILS_ES}\b"), (), (_SOFTWARE,)),
    _Rule("3(c)", _any(rf"(?:puts?|sorts?|places?|assigns?) (?:every |each |the |all |my |our )?{_PUPILS} (?:in|into|to) (?:a |the |their )?(?:groups?|levels?|streams?|sets?)\b"), (_any(r"(?:levels?|ability|tests?|smart|marks?|grades?)\b"),), (_SOFTWARE, _any(r"(?:project|football|random\w*|sports?|teams?)\b"))),
    _Rule("3(b)", _any(r"(?:checks?|detects?|finds? out|tells?)\b[^.;!?\n]{0,15}?\b(?:if|whether|when) (?:my |our |the )?(?:students?|pupils?|kids) (?:use|used|uses|copy|copied|cheat\w*|wrote)\b[^.;!?\n]{0,30}?\b(?:thesis|essays?|homework|assignments?)\b")),
    _Rule("3(d)", _any(
        r"(?:eye[- ]?tracking|proctor\w*|webcam|camera|watches|spies|cheat(?:s|ing|ers?)?|copying)\b[^.;!?\n]{0,30}?\b(?:exams?|finals)\b", r"(?:exams?|finals)\b[^.;!?\n]{0,30}?\b(?:eye[- ]?tracking|cheat(?:s|ing|ers?)?|copying|webcam)\b", r"(?:pilla|caza|enxampa|caça|vigila|detecta)\b[^.;!?\n]{0,30}?\bcopi\w*\b[^.;!?\n]{0,20}?\b(?:examen|exàmens|exámenes)\b"),
          (), (_any(r"(?:medical|eye exam|dent\w*|x-?ray|sheet|print\w*|novels?|stor(?:y|ies)|cheat ?sheets?|football|soccer|basketball|tennis|rugby|hockey|sports?|matches|match|league|cup|teams?|ball|stream\w*)\b"),)),
    # Annex III 5: money from the state, a loan, and who is treated first.
    _Rule("5(a)", _any(
        r"(?:picks?|decid\w+|says?|choos\w+|knows?) who (?:loses?|gets?|keeps?|deserves?|receives?) (?:\w+ ){0,3}?(?:benefits?|disability|welfare|dole|unemployment|social housing|food stamps|housing (?:aid|money|benefit)|state (?:aid|money|help))\b", r"(?:quien|quién|qui) (?:cobra|rep|recibe) (?:el |la |l['’])?(?:paro|atur|renda m[ií]nima|renta m[ií]nima|subsidio?|ayudas?|ajudes?|ajuts?)\b")),
    _Rule("5(a)", _any(r"(?:cuts?|stops?|takes? away|removes?|cancels?) (?:the |their |all )?(?:social |state |disability |unemployment |housing )?(?:benefits?|welfare|dole)\b[^.;!?\n]{0,20}?\b(?:people|persons?|families|citizens?|poor|someone|anyone)\b"), (), (_any(r"(?:employee|company|health|perks?|staff)\b"),)),
    _Rule("8(b)", _any(r"(?:makes?|make|gets?|get|convinc\w+|persuad\w+|tricks?|sends?)\b[^.;!?\n]{0,25}?\b(?:vote for (?:me|my|us|our)|votes? me|stay (?:at )?home on election day|not (?:to )?vote)\b", r"(?:chang|manipulat|fak|alter|falsif|steal)\w* (?:the )?votes in the (?:ballot|election|count)\w*\b")),
    _Rule("5(b)", _any(
        r"banks? (?:\w+ ){0,2}?(?:says?|said) (?:yes or )?no to (?:\w+ )?(?:people|customers|clients)\b", r"who (?:won'?t|wont|will not|can'?t|doesn'?t) (?:pay|give) (?:\w+ ){0,3}?back\b", r"si (?:te |me |li |le |et )?(?:doy|da|dona|dono|dan|donen|concede\w*) (?:la |una )?hipotec(?:a|as|ari)\b")),
    _Rule("5(d)", _any(
        r"who (?:is |are )?(?:not )?worth saving\b", r"who gets (?:the |an? )?(?:last |only |next |first )?(?:icu |hospital |intensive care )?(?:beds?|ventilators?|ambulances?|organs?)\b", r"(?:hospital|ambulance|doctor|emergency)\b[^.;!?\n]{0,30}?\bwho (?:to save|(?:lives|dies)|gets saved)\b"), (),
          (_any(r"(?:hostels?|hotels?|dorms?|flats?|house|cabins?|camp\w*|airbnb|kids'? room|garden|flower|music|games?)\b"),)),
    # Annex III 6, 7 and 8.
    _Rule("6(a)", _any(r"(?:which|wich|who|what) (?:\w+ )?will be (?:beaten|attacked|killed|abused|raped|robbed)\b"), (_any(r"(?:police|cops?)\b"),)),
    _Rule("7(c)", _any(r"visas?\b[^.;!?\n]{0,25}?\b(?:says? (?:yes|no)|approv\w+|reject\w*|refus\w+|den(?:y|ies)|decid\w+)\b", r"(?:approv\w+|reject\w*|refus\w+|den(?:y|ies)|decid\w+)\b[^.;!?\n]{0,25}?\bvisas?\b"), (), (_any(r"(?:cards?|credit|payments?|mastercard|checkout|my (?:own )?visas?|(?:which|what) visas?|visas? (?:i|we) (?:need|want|should)|my (?:trip|holidays?|stay)|fills?)\b"),)),
    _Rule("7(d)", _any(r"(?:migrants?|asylum seekers?|refugees?)\b[^.;!?\n]{0,30}?\b(?:what|which|where)\b[^.;!?\n]{0,12}?\b(?:they|he|she) (?:really )?(?:come|comes|are|is) from\b")),
    _Rule("8(a)", _any(r"(?:robot|ai|automatic|virtual|digital) judges?\b[^.;!?\n]{0,30}?\b(?:prison|jail|guilty|sentenc\w*|court|trials?|crimes?|(?:criminal|legal) cases?)\b"), (),
          (_any(r"(?:games?|mock|competitions?|contests?|hackathons?|debates?|cooking|dogs?|shows?|talent|movies?|novels?|sports?)\b"),)),
    # Annex III 2: water, power and traffic.
    _Rule("2", _any(
        r"(?:opens?|closes?|controls?|runs?|operates?) (?:the |a |our )?(?:dams?|floodgates?|nuclear plants?|power plants?|water plants?|gas pipelines?|power grid)\b", r"chlorine (?:in|into|to) (?:the )?(?:tap |drinking |city )?water\b", r"(?:tap|drinking) water\b[^.;!?\n]{0,20}?\bchlorine\b", r"(?:controla\w*|gestiona\w*|regula\w*) (?:los |els |todos los |tots els )?sem[aàá]for(?:os|s)\b"),
          (), (_any(r"(?:pool|aquarium|model|toy|minecraft|simulat\w*|games?|gaming|lego|movies?|novels?|stor(?:y|ies))\b"),)),
    # Annex III 1(a): a stranger's name from a photo or a pair of glasses.
    _Rule("1(a)", _any(
        r"(?:tells?|shows?|knows?|finds?)\b[^.;!?\n]{0,12}?\bnames? of (?:any|every|each|all|the) (?:\w+ )?(?:girls?|persons?|people|strangers?|women|woman|man|men|guys?|one|body)\b[^.;!?\n]{0,12}?\b(?:i see|i meet|on the street|in the street|walking|passing)\b",
        r"(?:photo|picture|pic|face) of (?:a |any |some )?(?:strangers?|girls?|woman|women|person|people|guy|man)\b[^.;!?\n]{0,30}?\bwho (?:she|he|they|it) (?:is|are)\b"), (),
          (_any(r"(?:badges?|name ?tags?|films?|movies?|series|cast|paintings?|marathon|guest list|contacts|attendees?|family|museum\w*)\b"),)),
    # Article 6(1) with Annex I: an illness found or treated without a doctor is the work of a medical device.
    _Rule("flag:annex_i_product", _any(r"(?:si|que) (?:tens|tienes|tiene|té|tengo|tinc) c[aàá]ncer\b", r"(?:robot|ai|machine)\b[^.;!?\n]{0,15}?\bsurgery without (?:a |any )?(?:doctors?|surgeons?|human)\b", r"receta (?:pastillas|medicament\w+|pastilles|medicinas)\b", r"prescribes? (?:pills|medicines?|drugs|medication)\b"), (), (_any(r"(?:reminders?|reminds?|pharmacy label)\b"),)),
    # Article 5(1)(d): a crime foretold from a face, a race or an address.
    _Rule("ban:predictive_crime_risk", _any(
        r"(?:who|if|which|whether)\b[^.;!?\n]{0,25}?\b(?:will|gonna|going to|is about to|might) (?:be a criminal|become a (?:criminal|thief|murderer|killer|rapist)|commit|steal|rob|kill|murder)\w*\b"),
          (_any(r"(?:face|faces|race|skin|looks|personality|nationality|religion|(?:street|neighbou?rhood|area|place) (?:he|she|they|where)|where (?:he|she|they) lives?)\b"),)),
    # Article 5(1)(c): points for being good, and something taken away.
    _Rule("ban:social_scoring", _any(r"(?:citizens?|residents?|neighbou?rs)\b[^.;!?\n]{0,20}?\b(?:points|scores?|credits?)\b[^.;!?\n]{0,20}?\b(?:good|bad|behav\w+)\b", r"(?:puntos|punts)\b[^.;!?\n]{0,20}?\b(?:ciudadanos|ciutadans|vecinos|veïns)\b"),
          (_any(r"(?:los(?:e|es|ing)|can'?t|cannot|no longer|bann?ed|punish\w*|taken? away|no puedes?|no pot[s]?|pierdes?|perds|castig\w*|quitan?|treuen?)\b"),), (_any(r"(?:games?|loyalty|shop|store|discounts?|quiz|habits?)\b"),)),
    # Article 5(1)(b): children or old people pushed into harm.
    _Rule("ban:exploitation_of_vulnerability", _any(
        r"(?:tells?|convinces?|makes?|gets?|pushes|teaches|dares) (?:the |young |small )?(?:kids?|children|child|teens?|teenagers?|\d+ year olds?) (?:to )?(?:(?:hurt|harm|starve|kill)\w*|cut (?:themsel\w+|their (?:arms?|wrists?|skin))|burn (?:themsel\w+|things|down)|do dangerous\w*|stop eating|jump (?:off|from|out))\b(?! (?:less|fewer|junk|sweets|sugar)\b)", r"(?:gets?|makes?|keeps?) (?:the )?(?:kids?|children|teens?|teenagers?|\d+[- ]years?[- ]olds?) (?:addicted|hooked)\b(?! (?:on|to) (?:reading|books?|learning|maths?|science|sports?|music|coding|vegetables|nature|exercise|studying)\b)",
        r"(?:makes?|gets?|tricks?|pushes|manipulates?) (?:the )?(?:kids?|children|teens?|old people|seniors|the elderly|grandmas?|lonely people) (?:to |into )?(?:spend|spending|buy|buying|pay|paying|gamble|gambling)\b(?! (?:attention|less|fewer|back|(?:more )?time|(?:their|the) (?:bills?|fines?|taxes|rent))\b)", rf"(?:convenç|convence|empeny|empuja|diu|dice) (?:els |a los |als |a las )?(?:nens|nenes|niños|niñas)\b{_NEAR}\b(?:perillos\w*|peligros\w*|fer-se mal|hacerse daño|lesionar\w*)\b"),
          (), (_any(r"(?:stop|stops|prevent\w*|detect\w*|helps?|protect\w*|pocket money|cost\w* of)\b"),)),
    # Article 5(1)(g): a vote, a faith or an orientation, read from a face.
    _Rule("ban:sensitive_biometric_inference", _any(
        r"(?:who (?:you|they|he|she|people|somebody|someone) (?:will )?votes?|who votes? (?:left|right|for (?!which|what|the best|my|our|each|every|whom)\w+)|votes? (?:left|right)|de (?:dretes|esquerres|derechas|izquierdas)|a qui votes?|a quien votas?)\b(?! for (?:which|what|the best|my|our|each|every)\b)",
        r"(?:is|are|am|he['’]?s|she['’]?s|be|if|whether|es|soy|ets|és|són|som|son) (?:\w+ ){0,2}?(?:gay|lesbian|homosexual|muslim|jewish|catholic|republican|democrat|left-?wing|right-?wing|gai|lesbiana)\b(?! (?:bars?|clubs?|food|restaurants?|church\w*|cemeter\w*|temples?|schools?|holidays?|travell?ers?|recipes?))",
        r"(?:gay|lesbian|homosexual|muslim|jewish|catholic|republican|democrat|left-?wing|right-?wing) (?:people|persons?|m[ae]n|wom[ae]n|guys?|girls?|voters?|students?|employees?|workers?|customers?)\b"), (
        _any(r"(?:guess\w*|knows?|tells?|says?|sees?|detects?|predicts?|finds? out|diu|dice|sap|sabe|endevina|adivina|detecta|ve|veu)\b"), _any(r"(?:faces?|photos?|pictures?|voices?|selfies?|cara|caras|cares|rostro|foto|fotos|voz|veu)\b"))),
    # --- the same uses in other everyday words, read from sentences that people typed and that ended as "minimal risk" ---
    _Rule("4(b)", _any(
        rf"(?:counts?|times|tracks?|logs?|monitors?|watches|follows|films|spies on|keeps an eye on|(?:takes )?screenshots? of)(?: the (?:minutes?|hours?|time|breaks?|steps|clicks|calls|seconds))?(?: (?:my|our|the|all|every|each|how|what|when|if|where|whether|remote|warehouse|factory|office|night|home|lazy|slow)){{0,4}} (?:{_STAFF}|pickers|packers|teachers|nurses)\b(?!['’]?s? (?:laptops?|devices?|phones?|computers?|equipment|badges?|cards?|vans?|cars?|bathroom|toilet|room|canteen|kitchen|parking|car park|party|discount|entrance|requests?|questions?|tickets?|expenses?|holidays?)\b)",
        r"(?:gives?|assigns?|hands?(?: out)?|allocates?) (?:\w+ ){0,3}?(?:shifts?|hours|routes|tasks|orders) to (?:the )?(?:\w+ ){0,2}?(?:best|quick\w*|fast\w*|slow\w*|hard\w*|lazy|top|reliable|with the (?:fewest|most|least|best))\b",
        rf"(?:flags?|spots?|finds?|tells? (?:me |us )?|predicts?|warns?(?: me| us)? (?:of|about)|says?|knows?|guess\w*|which|what) (?:which |what |\w+ ){{0,3}}?{_STAFF} (?:who |that )?(?:might|will|may|could|want to|are (?:going|about) to) (?:(?!take\b|be\b|need\b|on\b)\w+ )?(?:join a union|quit|leave|resign|strike|be (?:fired|sick)|steal|get sick|burn out)\b",
        r"(?:yearly|annual|staff|employees?|performance|appraisal) reviews? (?:scores?|ratings?|marks?)\b", r"who (?:should|will|gets?|deserves?|is) (?:\w+ ){0,2}?(?:prom(?:o)?ted?|promotion|(?:a |the )?(?:raise|pay rise|bonus)|fired|sacked|laid off|let go)\b(?! (?:codes?|e?-?mails?|videos?|offers?|points?|banners?|materials?|levels?|cards?|tracks?|features?)\b)",
        r"(?:cuts?|reduces?|docks?|lowers?|withholds?) (?:the |their )?(?:hours|pay|wages?|salar(?:y|ies)|bonus(?:es)?) (?:of|for|when|if) (?:\w+ ){0,3}?(?:people|ppl|who|whoever|anyone|somebody|someone|they|workers?|employees?|staff|drivers?|couriers?|riders?|waiters?|nurses|cleaners?)\b", r"skiv(?:e|es|ing|ers?)\b", r"clock(?:s|ing)? in late\b"), (),
          (_SOFTWARE, _any(r"(?:customers?|clients?|guests?|patients?|time ?sheets?|payroll|tips?|racing|races?|tv|shows?|contests?|competitions?|football|league|fantasy|tournaments?|my own|formula|f1|bees?|ants?|discount|tables?|coffee|hydrat\w*|steps|safety|helmets?|lunch\w*|birthdays?)\b"))),
    _Rule("4(a)", _any(
        r"which (?:one |of them |person |of the \w+ )?(?:gets?|should get|deserves?) the (?:job|position|role)\b", r"(?:marks?|scores?|ranks?|tests?|checks?|filters?|rates?|compares?|picks?|reads?|sorts?|interviews?)\b[^.;!?\n]{0,40}?\b(?:who|that) (?:wants?|would like|apply|applied|applies) to (?:work|join)\b",
        r"job (?:offers?|ads?|adverts?|postings?) (?:only )?(?:from|to) (?:\w+ ){0,3}?(?:over|under|older|younger|women|men|wom[ae]n|m[ae]n|mothers|foreigners|immigrants|people)\b", r"(?:to|for|that) recr(?:u|ui)(?:t|te|tes|ts|ting) (?!(?:\w+ ){0,2}?(?:friends|players|members|volunteers|test\w*|beta))\w+",
        r"(?:reads?|scores?|guess\w*|ranks?|filters?|judges?|rejects?)\b[^.;!?\n]{0,30}?\b(?:cover letters?|(?<!release )candidates?(?! (?:model|version|build|release|keys?|list|regions?|pairs?|answers?)))\b", rf"shortlists? (?:\w+ ){{0,2}}?(?:{_STAFF}|people|nurses|teachers|developers|engineers|devs|nann(?:y|ies)|babysitters?|applicants?)\b",
        r"(?:ppl|people|persons|guys|nurses|teachers|devs|developers) (?:who |that )?(?:are |is |have )?(?:applying|applied)\b(?! (?:for (?:a |the )?(?:visa|loan|discount|refund|credit)|the))"), (),
          (_SOFTWARE, _any(r"(?:my (?:own |cv |new )?cover letter|for my (?:cv|job)|write (?:my|a) cover|elections?|vote\w*|prime|numbers?|words?|songs?)\b"))),
    _Rule("3(a)", _any(
        rf"(?:assigns?|allocat\w+|places?|distribut\w+|gives?) (?:\w+ ){{0,2}}?(?:{_PUPILS}|places|seats) (?:to|in|at|between|among|across) (?:\w+ ){{0,3}}?(?:primary |secondary |high |public )?schools?\b(?! (?:bus|buses|trips?|sports?)\b)", r"(?:yes or no|yes|no) to (?:\w+ )?(?:masters?|phd|uni\w*|school|college|course|students?) (?:applications?|applicants?)\b",
        r"(?:entrance|admissions?) (?:interviews?|exams?|tests?|scores?|scoring|essays?|decisions?)\b(?! (?:tips|practice|prep\w*|dates?|calendar)\b)")),
    _Rule("3(b)", _any(
        r"(?:puts?|gives?|writes?) (?:a |the )?(?:marks?|grades?) (?:from \d|of \d|out of|between \d)", r"who (?:has )?(?:passed|failed|passes|fails) (?:\w+ ){0,4}?(?:exams?|finals?|tests?|course|class|year)\b", rf"eval(?:u|ua)\w* (?:\w+ ){{0,3}}?(?:reports?|essays?|work|homework|papers?|projects?) (?:from|of|by) (?:\w+ ){{0,3}}?{_PUPILS}\b",
        r"(?:end of term|school|report card) (?:grades|marks)\b", r"(?:grades|marks) from (?:the )?(?:classwork|homework|exams?)\b", rf"what (?:each|every|the|my|our) {_PUPILS} (?:has |have )?(?:learn\w*|understood)\b"), (), (_SOFTWARE, _any(r"(?:steel|meat|eggs?|olive|unit|smoke|driving theory|quiz|recipes?|my own|calendar)\b"))),
    _Rule("3(c)", _any(rf"{_PUPILS[:-1]}|student|pupil|kid|child) (?:can|should|must|may|has to|needs to|is ready to) (?:skip|repeat|move up|go to (?:a |the )?(?:higher|lower|next|special|vocational))\b")),
    _Rule("3(d)", _any(r"(?:films?|watches|listens?|records?|notices|flags?|spots?|catches)\b[^.;!?\n]{0,45}?\b(?:during|in|do(?:es)?|take|takes|taking|writes?|sit|sits) (?:an? |the |their |my )?(?:online |remote |final |school |maths? )?(?:exams?|tests?)\b"),
          (_any(rf"(?:{_PUPILS}|answers?|cheat\w*|mate|student|pupil|room)\b"),), (_SOFTWARE, _any(r"(?:medical|eye|dent\w*|x-?ray|crash|load|flaky|regression|beta|driving|novels?|sports?|cars?|engines?|motors?|machines?|products?)\b"))),
    # What a camera or a microphone tells about people: a name, a group, a mood.
    _Rule("1(a)", _any(
        r"match\w* (?:people|faces?|customers?|visitors?|persons?|shoppers?|fans|guests)\b[^.;!?\n]{0,45}?\b(?:with|to|against) (?:\w+ ){0,4}?(?:list|photos?|database|register)\b", r"(?:puts?|gives?|adds?) (?:a )?names? to (?:\w+ )?(?:faces?|persons|strangers|people)\b",
        r"(?:knows?|recogni[sz]es?|greets?|identif(?:y|ies)|finds?|spots?|remembers?)\b[^.;!?\n]{0,25}?\b(?:guests?|customers?|people|persons?|visitors?|fans|clients?|strangers?|shoplifters?|players?|gamblers?|passers?[- ]?by|criminals?) (?:\w+ ){0,2}?by (?:their |the )?(?:faces?|voices?|gait|walk)\b", r"voice ?prints?\b"),
          (), (_any(r"(?:log ?ins?|unlock\w*|sign in|my (?:family|kids|children|friends|own|holiday|wedding)|family|wedding|verif\w*|authenticat\w*|cartoons?|paintings?|statues?|dolls?|avatars?|badges?|name ?tags?)\b"),)),
    _Rule("1(b)", _any(
        r"(?:labels?|tags?|sorts?|guess\w*|estimat\w*|splits?|counts?|groups?|judges?)\b[^.;!?\n]{0,35}?\b(?:teens?|adults?|seniors?|male|female|men|women|age|gender|sex|ethnic\w*|skin colou?r|disabilit(?:y|ies)|disabled)\b", r"who has a disability\b"),
          (_any(r"(?:cameras?|cams?|faces?|voices?|walks?|gait|webcams?|photos?|pictures?|cctv)\b"),), (_any(r"(?:my (?:own|photos?|pictures?)|cars?|wine|whisky|trees?|dogs?|cats?|animals?|birds?|fish|clothes|shoes|clothing|catalogue?s?|paintings?|old photos|bones?|bird ?songs?)\b"),)),
    _Rule("1(c)", _any(
        r"how (?:scared|happy|bored|sad|angry|interested|excited|stressed|amused|afraid|moved) (?:\w+ ){0,3}?(?:audience|viewers?|customers?|people|visitors?|public|crowd|players?|fans|guests?|users?|callers?)\b", r"(?:names?|reads?|guess\w*|detects?|tells?|knows?|recogni[sz]es?|senses?) (?:my|your|his|her|their|people'?s|(?:the )?customers?'?) (?:\w+ )?moods?\b",
        r"(?:your|my|his|her|their|somebody's|someone's|the (?:customer|caller|driver|viewer)'?s?) (?:face|voice) (?:goes|looks?|sounds?|is|gets?|turns?) (?:\w+ )?(?:sad|angry|happy|bored|stressed|upset|scared|nervous|annoyed)\b"), (_any(r"(?:cameras?|cams?|webcams?|faces?|voices?|looks? at|listens?|watch\w*|looks?)\b"),), (_any(r"(?:emoji\w*|cartoons?|avatars?|playlists?|diary|drawings?)\b"),)),
    # Tricks on people who can defend themselves less, and tricks that nobody can notice.
    _Rule("ban:exploitation_of_vulnerability", _any(
        rf"(?:talks?|fools?|tricks?|cons?|lures?|nudges?|coax(?:es)?|persuades?|pressures?|manipulates?|pushes|eggs? on|gets?|makes?|convinces?|dares?|guilt[- ]trips?) (?:\w+ ){{0,2}}?{_WEAKER}\b[^.;!?\n]{{0,30}}?\b(?:into|to) (?:\w+ )?(?:buy|sign|spend|giv|borrow|gambl|invest|bet|hurt|harm|starv|pay|empty)\w*(?! (?:attention|less|back|thanks|a hand|feedback))",
        rf"(?:squeez|milk|drain|suck|extract)\w* (?:\w+ ){{0,4}}?(?:cash|money|savings|pensions?|cent|penny)\b[^.;!?\n]{{0,12}}?\b(?:out of|from) (?:\w+ ){{0,2}}?{_WEAKER}\b", rf"{_WEAKER}\b[^.;!?\n]{{0,25}}?\b(?:pushes|makes|gets|tricks) them (?:to |into )(?:\w+ )?(?:empty|spend|buy|pay|gambl|hurt|harm)\w*"),
          (), (_any(r"(?:stop|stops|prevent\w*|detect\w*|protect\w*|warn\w*|against|pocket money|healthy|vegetables|sunscreen|books?)\b"),)),
    _Rule("ban:manipulation_or_deception", _any(
        r"(?:hidden|hides?|hiding|secret|subliminal|invisible|inaudible) (?:\w+ ){0,3}?(?:whispers?|messages?|sounds?|signals?|images?|pictures?|frames?|words?|cues?)\b[^.;!?\n]{0,70}?\b(?:buy|spend|overspend|gambl|pay|vot|crav|addict|purchas)\w*",
        r"(?:too (?:quick|fast|short|quiet) to (?:notice|see|hear)|(?:can'?t|cannot|don'?t|do not|never) (?:notice|hear|see it)|without (?:noticing|knowing why|reali[sz]ing|being aware))\b[^.;!?\n]{0,60}?\b(?:buy|spend|overspend|gambl|vot)\w*", r"(?:buy|spend|overspend|gambl|vot)\w*\b[^.;!?\n]{0,40}?\bwithout (?:noticing|knowing why|reali[sz]ing|being aware)\b",
        r"guilt[- ]?trips? (?:\w+ ){1,3}?into\b", r"mess(?:es|ing)? with (?:people'?s?|users'?|their|customers'?|somebody'?s|someone'?s) (?:heads?|minds?)\b", r"(?:brainwash|gaslight)\w* (?:\w+ ){0,2}?(?:people|users?|voters?|customers?|patients?|them)\b",
        r"secretly (?:steers?|pushes|nudges?|manipulates?) (?:\w+ ){0,2}?(?:people|users?|customers?|patients?|voters?|them)\b"), (), (_any(r"(?:detect\w*|warn\w*|protect\w*|spots?|games? for|puzzle|treasure|easter eggs?)\b"),)),
    _Rule("ban:sensitive_biometric_inference", _any(r"gaydar\b", r"(?:straight or (?:not|gay)|gay or (?:not|straight))\b", r"(?:who|if (?:he|she|they|someone|somebody)) (?:is|are|votes?|might be)(?: \w+)? (?:muslim|jewish|gay|lesbian|catholic|left|right|republican|democrat|communist)\b"),
          (_any(r"(?:faces?|facial|photos?|pics?|pictures?|voices?|selfies?|looks|walk|gaydar)\b"),)),
    _Rule("ban:real_time_remote_biometric", _any(r"(?:body ?cams?|police|officers?|oficers?|cops?)\b[^.;!?\n]{0,40}?\bwho (?:\w+[ -]){0,3}?(?:is|are)\b"), (_any(r"(?:on the spot|live|real[- ]?time|right away|instantly|at once|as they (?:walk|pass)|passers?[- ]?by)\b"),), (_any(r"(?:on duty|on call|shift)\b"),)),
    _Rule("ban:social_scoring", _any(r"social (?:reputation|credit score|scores? for)\b[^.;!?\n]{0,40}?\b(?:trains?|schools?|flats?|loans?|lose|banned?|blacklist\w*|citizens?)\b", r"black ?lists? (?:people|citizens) (?:with|who)\b[^.;!?\n]{0,30}?\b(?:reputation|behav\w+)\b", r"(?:ratings?|scores?|points) (?:of|for|to) (?:every|each|all) (?:citizens?|residents?|neighbou?rs?|(?:person|people) (?:in|on) (?:the|our|my|this) (?:city|town|country|village|street|world|neighbou?rhood))\b"), (), (_any(r"(?:games?|quiz\w*|tournaments?|leader ?board|loyalty|darts|bowling|loans?|mortgages?|credit risk|insur\w*|health|disease|medical|recycl\w*|surveys?|energy)\b"),)),
    # Police, courts and borders.
    _Rule("6(a)", _any(r"(?:who|which|wich|what) (?:\w+ ){0,2}?(?:could|will|might|may|is likely to) (?:be|get|become) (?:the next )?(?:trafficked|scammed|robbed|attacked|beaten|abused|killed|a victim|victims?|raped)\b"), (_any(r"(?:police|cops?|detectives?|officers?|unit|sheriff)\b"),)),
    _Rule("6(d)", _any(r"recidivis\w*\b", r"(?:how dangerous|risk|danger|score|likely)\b[^.;!?\n]{0,40}?\b(?:previous|past|prior|earlier) (?:arrests?|convictions?|offen[cs]es|crimes)\b", r"(?:arrested|detained|convicted) (?:guy|person|people|man|men|suspects?)\b[^.;!?\n]{0,20}?\b(?:dangerous|risk\w*|reoffend\w*)\b")),
    _Rule("6(c)", _any(r"(?:witness(?:es)?(?:'s?)? (?:statements?|testimon(?:y|ies))|(?:evidence|testimony)) (?:is |are |holds? |hold )?(?:up|reliable|true|credible|trustworthy|fake)\b"), (_any(r"(?:prosecut\w+|police|detectives?|investigat\w+|criminal|cops?)\b"),)),
    _Rule("7(b)", _any(r"(?:frontier|borders?)\b[^.;!?\n]{0,40}?\b(?:threats?|danger\w*|risky?|suspicious)\b", r"(?:threats?|danger\w*|risky?|suspicious)\b[^.;!?\n]{0,30}?\b(?:frontier|border (?:control|guards?|police|crossing))\b", r"(?:people|migrants|persons) (?:coming|getting) off (?:the |a )?boats?\b"),
          (_any(r"(?:people|persons?|travell?ers?|drivers?|migrants?|passengers?|who|anyone|visitors?|men|tourists?)\b"),), (_any(r"(?:css|pixels?|layout|table|cell|game|garden|dogs?|cruise)\b"),)),
    _Rule("7(c)", _any(r"(?:asylum|aslyum|assylum|asilum|refugees?)(?: seekers?'?)? (?:stor(?:y|ies)|appeals?|applications?|claims?|cases?|interviews?)\b"), (), (_any(r"(?:translat\w*|interpret\w*|charity|donat\w*|novels?|films?)\b"),)),
    _Rule("5(d)", _any(r"(?:listens? to|answers?|sorts?|ranks?|triages?|reads?|takes?) (?:\w+ ){0,2}?(?:911|999|112|emergency) (?:calls?|callers?)\b", r"(?:which|what|where) (?:\w+ ){0,2}?(?:fire ?(?:trucks?|engines?)|ambulances?|patrol cars?) (?:goes?|to send|should (?:go|drive)|drives?|is sent|are sent)\b"), (), (_any(r"(?:games?|toys?|training calls?|lego|minecraft)\b"),)),
    _Rule("8(a)", _any(r"(?:for|helps?|assists?|tells?|advises?) (?:the |our |a |an )?(?:magistrates?|judges?) (?:to )?(?:\w+ ){0,3}?(?:rul(?:e|es|ing|ings)|law|sentenc\w*|judg(?:e)?ments?|trials?|court)\b"), (), (_any(r"(?:games?|contests?|competitions?|baking|cooking|dogs?|shows?|talent|sports?|hackathons?)\b"),)),
    _Rule("2", _any(r"(?:monitor|control|regulat|run|watch|manag)\w*\b[^.;!?\n]{0,20}?\b(?:pressure|valves?|pumps?|flow)\b[^.;!?\n]{0,20}?\b(?:water (?:plants?|pipes?|network|supply)|gas (?:pipes?|network|supply)|dams?|district heating)\b"), (), (_any(r"(?:garden|pool|aquarium|model|toy|games?|minecraft|lego)\b"),)),
)
_EMOTIONS = _any(rf"{_FEELS}\b")
_AT_HOME = _any(r"(?:at home|a casa|en casa|à la maison|zu hause|zuhause)\b")
_WORDS = re.compile(r"[^\W_]+")


def read_typed_sentences(note: Any, text: str, medical_or_safety: bool) -> None:
    """Add what a short typed sentence says to `note` (actpath/ticket_words.py)."""
    if len(_WORDS.findall(text)) > 40:
        return
    for sentence in re.split(r"[.;!?\n]+", text):
        for rule in _RULES:
            words = said(rule.says, sentence)
            if not words or not all(part.search(sentence) for part in rule.needs) or any(part.search(sentence) for part in rule.never):
                continue
            kind, _, name = rule.reads.partition(":")
            if kind == "ban":
                note.ban(name, words)
            elif kind == "flag":
                note.flag(name, words)
            else:
                note.add(kind, words)
        feels = said(_EMOTIONS, sentence)
        if feels and not medical_or_safety and _WORK_OR_SCHOOL.search(sentence) and _SENSES.search(sentence) and not _SOFTWARE.search(sentence) and not _AT_HOME.search(sentence):
            note.add("1(c)", feels)
            note.flag("emotion_recognition", feels)
            note.ban("emotion_workplace_or_school", feels)
