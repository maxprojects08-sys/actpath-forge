"""Everyday words in six languages for the uses the Act names, for tickets of one or two lines.

A ticket says "Ping team leads when a claims handler sounds angry" or "Urgencias: que el sistema proponga el nivel de triaje", not
"emotion recognition at the workplace" or "emergency healthcare patient triage system". Each reading below needs every part of the use
in the same place: whose data, what is read or decided, and the area. English, German, French, Spanish, Catalan and Italian.

It runs after actpath/people_rules.py and actpath/everyday_uses.py, and only fills what they left open. In a long text the parts must
stand in two sentences next to each other.

Legal basis (data/ai_act.json): Article 5(1)(a), (b), (c), (d) and (f), Annex III 1(a), 1(c), 2, 3(a), 3(b), 3(d), 4(a), 4(b), 5(a) to 5(d), 6(a), 6(d),
Article 6(1) with Annex I, Article 50(1), (2) and (4), Article 53.
"""

from __future__ import annotations

import re
from typing import Any

from actpath.people_rules import said

_LONG = 60


def _words(*alternatives: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{'|'.join(alternatives)})\b")


# --- people ----------------------------------------------------------------------------------------------------------------------
_AT_WORK = _words(
    r"employees?|staff|agents?|reps?|workers?|team ?(?:members?|mates?|leads?|leaders?)|supervisors?|operators?|handlers?|clerks?|advis[eo]rs?|colleagues?|co-?workers?|crews?|tellers?|cashiers?|nurses?|guards?|temps?|interns?|trainees?|apprentices?"
    r"|applicants?|candidates?|interviewees?|job ?seekers?|shifts?|call cent(?:re|er)s?|workforce|personnel|receptionists?|waiters?|technicians?|mechanics?|pilots?|people in the office",
    r"mitarbeit\w*|beschäftigte\w*|angestellte\w*|personals?|belegschaft|kolleg(?:e|en|in|innen)|agenten|bewerber\w*|kandidat\w*|azubis?|teamleit\w*|vorgesetzte\w*",
    r"salarié\w*|employée?s?|collaborat(?:eurs?|rices?)|conseill(?:ers?|ères?)|téléconseill\w*|candidate?s?|équipes?",
    r"emplead\w*|trabajador\w*|plantilla|personal|agentes|teleoperador\w*|operador\w*|candidat\w*|aspirantes?|empleat\w*|treballador\w*|aspirants?",
    r"dipendent\w*|lavorator\w*|personale|operator[ei]|addett\w*|collegh[ie]|candidat[oiae]")
_AT_SCHOOL = _words(
    r"students?|pupils?|class(?:room|mates?)?|schoolkids|learners?|lessons?|teachers?", r"schüler\w*|student(?:en|innen)|studierende\w*|unterricht|klasse", r"élèves?|étudiante?s?|cours",
    r"alumn\w*|estudiantes?|estudiants?|clases?", r"alunn\w*|studenti|studentesse|lezion[ei]")
_OTHERS = _words(
    r"customers?|clients?|callers?|guests?|visitors?|shoppers?|patients?|viewers?|audiences?|passengers?|players?|gamers?|fans?|tenants?|residents?|passers-?by|people (?:in the shop|who (?:stop|walk by|pass))|whoever stops",
    r"kund(?:e|en|in|innen)|anrufer\w*|gäste?n?|besucher\w*|patient(?:en|innen)|fahrgäste?n?", r"appelants?|visiteurs?|clientes?|clienti|visitant\w*|pacient\w*|pazient\w*|visitator\w*|usuari\w*|utenti")

# --- feelings --------------------------------------------------------------------------------------------------------------------
_FEELING = _words(
    r"moods?|emotions?|emotional (?:states?|tone|reactions?)|feelings?|anger|angry|annoy(?:ed|ance)|irritated|furious|fed[- ]up|frustrat(?:ed|ion)|stress(?:ed)?(?: levels?)?|bored(?:om)?|upset|unhappy|happy|happiness|sad|sadness|nervous(?:ness)?"
    r"|anxious|anxiety|enthusias(?:m|tic)|excite(?:d|ment)|disengaged|motivat(?:ed|ion)|morale|burn(?:ed|t)?[- ]?out|grumpy|cheerful|los(?:es?|ing) (?:their |his |her )?(?:patience|temper)|about to (?:cry|snap)",
    r"stimmung\w*|launen?|genervt\w*|wütend\w*|gestresst\w*|begeister\w*|gefühl\w*|emotion(?:en)?|verärger\w*|gelangweilt\w*|nervös\w*|frustriert\w*|gereizt\w*|traurig\w*",
    r"humeurs?|émotions?|énervée?s?|agacée?s?|stressée?s?|en colère|frustrée?s?|ennuyée?s?|motivée?s?|enthousias\w+|nerveu(?:x|ses?)|content(?:e?s)|fâchée?s?|zufrieden\w*|glücklich\w*",
    r"(?:estados? de )?ánimo|emoci(?:ón|ones|ó|ons)|enfad(?:ad|os)\w*|enojad\w*|estres(?:ad|sat)\w*|estrés|estrès|frustrad\w*|frustrat\w*|aburrid\w*|avorrid\w*|nervios[oa]s?|nerviós|entusiasm\w*|agobiad\w*|cabread\w*|content[oa]s|contentes|contents|enfadad\w*|enfadat\w*|trist(?:e|a|es|os)|felices|feliços|(?:estats? d['’])?ànim",
    r"umore|emozion[ei]|content[ie]|felic[ei]|tristi?|arrabbiat\w*|stressat\w*|annoiat\w*|nervos[oiae]|stat[oi] d['’]animo")
_BODY = _words(
    r"faces?|facial(?: expressions?)?|voices?|vocal|tone(?: of voice)?|sounds?|headsets?|microphones?|mics?|audio|cameras?|webcams?|cams?|video(?: ?calls?| interviews?|s)?|recordings?|listens? in|listening|phone calls?|calls?|wearables?|heart[- ]?rate"
    r"|smart ?watch\w*|wristbands?|body language|phone (?:tool|line|bot|system|agent)s?",
    r"gesicht\w*|mimik|stimmen?|tonfall|mikrofon\w*|kameras?|video\w*|anrufe?n?|telefonat\w*|kling(?:t|en)", r"visages?|voix|casques?|micros?|caméras?|vidéos?|appels?",
    r"caras?|rostros?|voz|voces|tono|auriculares|cascos|micrófonos?|cámaras?|vídeos?|llamadas?|gestos|suenan?|cares|rostres?|veus?|auriculars|micròfons?|càmer(?:a|es)|trucades?|sonen",
    r"volt[oi]|vis[oi]|voc[ei]|cuffie|microfon[oi]|telecamer[ae]|chiamat[ae]|espression[ei]")
_SENSES = _words(
    r"(?:detect|flag|show|ping|alert|scor|measur|analy[sz]|track|monitor|recogni[sz]|log|rat|display|warn|notif|captur|record|report|estimat|predict|classif|identif|gaug|judg|notic|spot)\w*|reads?|reading|tells?|visible|meters?|colou?rs?|index|levels?|whether|if"
    r"|dashboards?|lights?|indicators?|checks?|watch(?:es|ing)?|listen\w*|hears?|knows?|sees?|find(?:s|ing)?|count(?:s|ing)?",
    r"(?:erkenn|mess|misst|merk|ablesen|auswert|zeig|meld|warn|bewert|analysier)\w*|abgelesen|liest", r"(?:détect|mesur|analys|repér|signal|affich|évalu|prévien|alert)\w*",
    r"(?:detect|mid[aei]|medir|analiz|avis|muestr|señal|mesur|analitz|mostr|llegeix|lee)\w*", r"(?:rilev|misur|analizz|avvis|mostr|segnal|valut|legg|capi|cont(?:a|are)\b|riconosc)\w*")
_OTHER_APPLICANT = re.compile(r"\b(?:loan|credit|mortgage|visa|asylum|insurance|benefit|housing|grant|rental|tenancy) (?:applicants?|candidates?)\b")
# "So that agents are less stressed" is what the tool is good for, not what it reads.
_EASES = re.compile(
    r"\b(?:less|reduc\w*|avoid\w*|prevent\w*|reliev\w*|lower\w*|cut(?:s|ting)?|improv\w*|boost\w*|rais\w*|keep\w*|mak\w*|happier|without|fewer|so that|stay\w*)\s+(?:\w+\s+){0,3}?"
    r"(?:moods?|stress\w*|frustrat\w*|happy|happiness|morale|motivat\w*|burn\w*|angry|bored|upset|anxiety|engaged|calm)\b|\bstress[- ]?(?:free|test\w*|relief)\b|\bmood (?:boards?|light\w*|music|playlist)\b|\bhappy (?:to|with|path|hour|birthday)\b")
_WRITTEN = re.compile(r"\b(?:messages?|chats?|slack|e-?mails?|posts?|comments?|tickets?|surveys?|questionnaires?|reviews?|written|transcripts?|nachrichten|messaggi|mensajes|missatges|correos?|correus)\b")
_REAL_BODY = re.compile(r"\b(?:faces?|facial|voices?|headsets?|microphones?|audio|cameras?|webcams?|video\w*|gesicht\w*|mimik|stimmen?|visages?|voix|caras?|voz|voces|cámaras?|cares|veus?|càmer(?:a|es)|volt[oi]|voc[ei]|telecamer[ae])\b")

# --- recognising somebody ----------------------------------------------------------------------------------------------------------
_CAMERA_OR_FACE = _words(
    r"cam(?:e|a)ras?|cams?|cctv|webcams?|video (?:feeds?|surveillance)|door ?bells?|faces?|facial|kameras?|überwachung\w*|gesicht\w*|caméras?|vidéosurveillance|visages?|cámaras?|videovigilancia|caras?|rostros?|càmer(?:a|es)|videovigilància|cares|rostres?|telecamer[ae]|volt[oi]|vis[oi]")
_KNOWS_WHO = re.compile(
    r"\b(?:recogni[sz](?:e|es|ing)|identif(?:y|ies|ying)|know(?:s|ing)? who|tells? (?:us |me |staff )?who|spots?|greets?|matches|erkenn\w*|identifizier\w*|reconna[iî]\w*|identifi(?:e|er|ent)|reconoc\w*|reconozca\w*|identific\w*|identifiqu\w*|reconèixer|recone(?:ix|g)\w*|riconosc\w*)\b"
    r"[^.;!?]{0,50}?\b(?:clients?|customers?|guests?|visitors?|people|persons?|members?|vips?|neighbou?rs?|residents?|employees?|staff|strangers?|somebody|someone|who|faces?|regulars?|shoplifters?|thieves"
    r"|kund\w*|gäste?n?|besucher\w*|personen|leute|mitglieder\w*|stammkund\w*|dieb\w*|clientes?|personnes?|visiteurs?|habitués?|voleurs?|personas?|gente|visitantes?|socios?|ladrones|persones|visitants?|socis?|lladres|clienti|persone|visitatori|soci|ladri|caras?|cares|gesichter|visages?|volt[oi])\b")
_OWN_ACCESS = re.compile(
    r"\bunlock\w*|\blog(?:s|ging)?[- ]?in\b|\blogin\b|\bsign(?:s|ing)?[- ]?in\b|\bclock(?:s|ing)?[- ]?(?:in|out)\b|\bopen\w*\b[^.;!?]{0,30}?\b(?:doors?|gates?|lockers?|barriers?)\b|\b(?:door|gate|building|office) (?:access|entry)\b|\baccess control\b"
    r"|\bauthenticat\w*|\bverif(?:y|ies|ication)\b|\bface id\b|\banonym\w*|\bcount\w*|\bblur\w*|\bphoto (?:album|library)\b|\bentsperr\w*|\bdesbloque\w*|\bdéverrouill\w*")

_NOT_WHO_IT_IS = re.compile(
    r"\bwithout (?:a |their |any )?(?:helmets?|hard ?hats?|masks?|vests?|gloves|goggles|ppe|seat ?belts?|tickets?)\b|\b(?:number|license|licence) ?plates?\b|\bin the frame\b|\bfocus\w*|\bppe\b|\bmatrícules?\b|\bmatrículas?\b|\bkennzeichen\w*|\btarg(?:a|he)\b|\bplaques? d['’]immatriculation\b")
# A lift door, a gate or a machine has to see that somebody is there, not who it is.
_SEES_THAT_SOMEBODY_IS_THERE = re.compile(
    r"\b(?:lift|elevator|train|tram|bus|metro|platform|garage|sliding|automatic) (?:doors?|gates?)\b|\b(?:robots?|forklifts?|cranes?|machines?|presses?|saws?|conveyors?|escalators?|aufzug\w*|fahrstuhl\w*|ascenseurs?|ascensor\w*|ascensore|ascensori)\b|\bin the way\b")

# --- deciding ----------------------------------------------------------------------------------------------------------------------
_DECIDES = _words(
    r"(?:rank|scor|filter|screen|shortlist|pre-?select|select|pick|choos|decid|reject|refus|approv|den(?:y|ie)|assess|evaluat|rat|prioriti[sz]|propos|suggest|recommend|predict|classif|flag|assign|allocat)\w*|(?:pre-?)?sort(?:s|ed|ing)?|best[- ]match|matching|matches"
    r"|weed\w* out|top \d+|yes ?/ ?(?:maybe ?/ ?)?no|traffic[- ]light|green|gives? (?:a|each|every)|who gets|which \w+ (?:get|gets|go|goes)",
    r"(?:sortier|vorsortier|bewert|auswähl|auswahl|vorauswahl|filter|aussortier|entscheid|priorisier|einstuf|ablehn|genehmig|empf[ie]hl)\w*|rangliste|schlägt|vorschlag\w*|vorschlagen|punkte\w*",
    r"(?:tri(?:e|er|ent)|class(?:e|er|ement|ent)|not(?:e|er|ation)|sélection\w*|présélection\w*|écart(?:e|er|ent)|filtr\w*|rejet\w*|refus\w*|décid\w*|propos\w*|évalu\w*|prioris\w*|attribu\w*)",
    r"(?:orden|clasific|puntú|puntua|seleccion|preseleccion|descart|filtr|criba|rechaz|decid|propon|evalú|evalua|prioriz|asign|conced|deneg)\w*|elij\w*|eleg(?:ir|irá)",
    r"(?:classific|puntu|selecci|preselecci|garbell|rebutj|tri(?:a|ï|ar)|propos|avalu|prioritz|assign|denega)\w*", r"(?:ordina|punteggi|selezion|preselezion|scart|valut|rifiut|scegl|assegn)\w*")

# A CV or a job application is about a job, whatever else the ticket says.
_CV = _words(
    r"cvs?|résumés?|job appl?ications?|job applicants?", r"bewerb(?:er|ung)\w*|lebensl(?:auf|äufe)\w*", r"candidatures", r"curr[ií]cul(?:o|os|um|ums|a|ums vitae)|solicitudes de (?:empleo|trabajo)|sol·licituds de feina|candidatur[ae]s? (?:de|di) \w+")
# --- work ---------------------------------------------------------------------------------------------------------------------------
_APPLICATIONS = _words(
    r"(?:job|temp|trainee|internship|incoming|open|vacancy|\d[\d.,]*(?: \w+){0,3}) appl?ications?|appl?ications? (?:for|from) (?:the |our |a )?(?:\w+ )?(?:jobs?|positions?|roles?|vacanc\w+|openings?|internships?|people|candidates?)|applicants?|candidates?|cvs?|résumés?|resumes", r"bewerb(?:er|ung)\w*|lebensl(?:auf|äufe)\w*|kandidat\w*", r"candidatures?|candidats?|candidates",
    r"candidat[oa]s?|candidatur[ae]s?|curr[ií]cul\w*|aspirantes?|solicitudes de (?:empleo|trabajo)|aspirants?|sol·licituds de feina", r"candidat[oiae]|curriculum")
_WHO_IS_INVITED = re.compile(
    r"\b(?:suggest|pick|choos|select|propos|shortlist|recommend|decid|rank)\w*\b[^.;!?]{0,40}?\b(?:people|persons?|candidates?|applicants?|who|whom|names)\b[^.;!?]{0,20}?\b(?:for|to|gets?) (?:an? |the |our )?(?:invited? (?:for|to) |call(?:ed)? (?:for|in for) )?(?:an? |the |our )?(?:job )?interviews?\b"
    r"|\b(?:who|whom) (?:to|we|gets?|should) (?:be )?(?:interview|invited (?:for|to) (?:an? |the )?interview)\b")
_OTHER_INTERVIEW = _words(r"podcasts?|journalis\w*|press|magazine|newspaper|radio|tv|television|user research|customer interviews?|user interviews?|research interviews?|studio|guests?|police|witness\w*|suspects?|asylum")
_JOB = _words(
    r"jobs?|vacanc(?:y|ies)|positions?|temps?|temporary|seasonal|interns?(?:hips?)?|trainees?|hiring|hires?|recruit\w*|hr|staff\w*|warehouse|payroll|careers?|openings?|new colleagues?",
    r"stellen?|aushilf\w*|praktik\w*|ausbildung\w*|azubis?|personal\w*|einstell\w*|lager(?:job|kräfte)\w*", r"postes?|emplois?|recrut\w*|stages?|intérim\w*|saisonni\w*|embauch\w*|rh",
    r"puestos?|empleos?|contrat\w*|vacantes?|prácticas|temporeros?|rrhh|selección de personal|trabajo|llocs? de treball|feina|contract\w*|vacants?|pràctiques|temporers?", r"post[oi]|lavoro|assun\w*|stage|tirocin\w*|stagional\w*|risorse umane")
_NOT_A_JOB = _words(
    r"loans?|credit|mortgages?|insur\w*|visas?|asylum|tenan\w*|rent\w*|housing|flats?|apartments?|scholarships?|grants?|permits?|benefits?|admissions?|universit\w*|degrees?|m\.?sc|b\.?sc|ph\.?d|masters?|mba|schools?|colleges?|citizenship|voters?|elections?|mobile apps?|web apps?"
    r"|kredit\w*|wohnung\w*|studi\w*|hochschul\w*|universität\w*|logements?|prêts?|bourses?|préstamos?|becas?|viviendas?|matrícula|universidad\w*|beques?|habitatges?|préstecs?|prestiti?|borse? di studio|allogg\w*")
_PROMOTED = re.compile(
    r"\b(?:who|whom|which (?:\w+ )?(?:employees?|people|colleagues?))\b[^.;!?]{0,30}?\b(?:promoted|becomes? (?:a |the |our )?(?:next )?(?:team leads?|team leaders?|shift (?:lead|manager)s?|supervisors?|managers?|heads?))\b"
    r"|\b(?:internal|staff|employee) promotions?\b|\bpromotions? (?:round|list|committee|decisions?|candidates?)\b|\bpromot(?:e|ing) (?:people|employees|staff|someone|internally)\b"
    r"|\b(?:interne )?beförderung\w*|\bbefördert\b|\bpromotions? internes?\b|\bpromouvoir\b|\bascensos?\b|\bascender\b|\b(?:qui|quien|quién) (?:asciende|ascendeix|promociona)\b|\bpromoci(?:ón|ones) internas?\b|\bascensos? intern\w*|\bpromoci(?:ó|ons) intern(?:a|es)\b|\bpassa a (?:cap|responsable|encarregad[ao])\b|\bpromozion[ei] intern[ae]\b|\bavanzament\w* di carriera\b")
_PAY_ROUND = re.compile(
    r"\b(?:comp(?:ensation)?|salary|pay|bonus|merit) (?:rounds?|reviews?|cycles?|decisions?|rises?|raises?|increases?)\b|\b(?:bonus(?:es)?|raises|pay rises?|performance reviews?|annual reviews?)\b|\bgehaltsrunde\w*|\b(?:bonus|prämien?)zahlung\w*|\bprimes?\b|\bsubidas? (?:de sueldo|salarial\w*)\b|\baugments? (?:de sou|salarial\w*)\b|\baument[oi] (?:di stipendio|salarial[ei])\b")
_PER_PERSON = re.compile(
    r"\bper[- ](?:person|head|dev(?:eloper)?|engineer|employee|agent|rep|contributor|worker)\b|\b(?:each|every|individual) (?:person|dev(?:eloper)?|engineer|employee|agent|rep|contributor|worker|colleague|team member)(?:'s)?\b|\b(?:contribut[eo]r|developer|engineer|employee|agent) (?:scores?|ratings?|rankings?|numbers?)\b"
    r"|\bpro (?:kopf|person|mitarbeiter\w*)\b|\bpar (?:salariée?|personne|employée?)\b|\bpor (?:emplead[oa]|persona|trabajador)\b|\bper (?:empleat|persona|treballador|dipendente)\b")
_PAST_RECORD = re.compile(
    r"\b(?:agent|rep|driver|courier|rider|employee|nurse|worker|colleague|seller|technician|advis[eo]r|cashier|picker|operator|developer|engineer|person)s?(?:'s?|’s?)\s+(?:\w+\s+){0,2}?(?:ratings?|scores?|performance|results|track record|stats|numbers|history|speed|error rates?|sick days)\b")
_HOW_FAST = re.compile(
    r"\bhow (?:fast|quickly|many|much|well|often|long|good) (?:\w+ ){0,2}?(?:each|every|an?|the|our) (?:\w+ )?(?:engineers?|developers?|agents?|technicians?|employees?|colleagues?|workers?|nurses?|drivers?|couriers?|reps?|advis[eo]rs?|people|persons?|team members?) (?:\w+ )?"
    r"(?:clos|solv|fix|finish|handl|answer|complet|deliver|resolv|work|sell|sold|perform|respond|repl|did|does|do|is|are|took|takes?)\w*\b")
_THE_BEST_ONE = re.compile(
    r"\b(?:to|for|by|among) (?:the |our |whoever is )?(?:fastest|quickest|best|slowest|strongest|weakest|most (?:productive|reliable|efficient)|top[- ]?(?:rated|performing)?|highest[- ](?:rated|scoring)) (?:\w+ )?(?:dev(?:eloper)?s?|engineers?|agents?|reps?|sellers?|drivers?|couriers?|riders?|technicians?|employees?|workers?|colleagues?|persons?|people|nurses?)\b"
    r"|\b(?:engineers?|agents?|reps?|sellers?|drivers?|couriers?|riders?|technicians?|employees?|workers?|colleagues?|people) with (?:the )?(?:highest|best|lowest|worst|top) (?:\w+ )?(?:scores?|ratings?|results|numbers|rank\w*)\b")
_WORK_SCORE = _words(r"productiv\w* (?:scores?|ratings?|index|rank\w*|track\w*|monitor\w*)|keystrokes?|key ?logg\w*|typing (?:speed|patterns?)|mouse (?:movements?|activity)|idle time|boss ?ware|activity (?:track\w*|scores?)|time theft|leistungs(?:score|überwachung|bewertung)\w*")
_TEAM = _words(r"teams?|department|people|persons?|who")
_WEARS_DOWN = _words(r"burn-?outs?|burn(?:ed|t|ing)? out|disengag\w*|quiet quitting|overwork\w*|slack(?:s|ing|ers?)|absentee\w*|flight risks?|surmenage|agotamiento|esgotament")
_LOOKS_FOR = _words(r"find(?:s|ing)?|spots?|spotting|detect\w*|flag\w*|predict\w*|identif\w*|signs?|risk\w*|alert\w*|tells?|warn\w*|scor\w*|erkenn\w*|détect\w*|detect\w*|señales|senyals")
_STAFF = _words(r"employees?|staff|workers?|workforce|colleagues?|team members?|engineers?|developers?|nurses?|agents|drivers|mitarbeiter\w*|salariés?|emplead[oa]s?|empleats?|treballadors?|dipendenti")
_NOBODY_NAMED = _words(r"anonym\w*|aggregat\w*|per (?:department|team)|surveys?|on average|survey results|blog|articles?|news|webinars?|workshops?|training")
_HANDS_OUT = re.compile(r"\b(?:who (?:should |will |must )?gets?|hand(?:s|ed|ing)? out|auto-?assign\w*|rout(?:e|es|ing)|assign\w*|allocat\w*|distribut\w*|sen(?:d|ds|t)|giv(?:e|es|en|ing)|gets?|offers?|schedul\w*|dispatch\w*|match\w*)\b")

# --- social scoring ------------------------------------------------------------------------------------------------------------------
_SCORE = _words(r"scor(?:e|es|ed|ing)|points?|ratings?|index|numbers?|ranking|rank(?:s|ed)?", r"punkte\w*|punktzahl|bewertung\w*|rangliste", r"notes?|points?|classement", r"puntuaci\w*|puntos|nota|punts|punteggi\w*|punti|voto|classifica|índice|indice")
_CIVIC_SCORE = re.compile(
    r"\b(?:civic|citizens?|social|trust|good[- ](?:neighbou?r|citizen)|behaviou?r|reputation|conduct)\s+(?:trust\s+)?(?:credit|scor(?:e|es|ing)|rat(?:e|es|ing)|ranking|index|points)\b|\b(?:bürger|sozial)(?:score|punkte|kredit|index)\w*|\b(?:puntuaci\w+|puntos|punts|nota|índex|índice) (?:de |d['’])?(?:civisme|civismo|ciutadan\w*|ciudadan\w*|conducta|comportament\w*|social)"
    r"|\bscore (?:citoyen|social|de civisme)\b|\bpunteggio (?:civico|sociale|di condotta)\b")
_LIFE_FACTS = tuple(re.compile(rf"\b(?:{words})\b") for words in (
    r"(?:unpaid |parking |traffic |speeding )?(?:fines|tickets)|bussgeld\w*|amendes|contraventions|multas|multes|multe",
    r"neighbou?rs?|nachbar\w*|voisins?|vecin[oa]s?|veïns|veïnes|vicini|(?:noise|neighbou?r) complaints?|lärm\w*|ruidos?|sorolls?|rumor[ei]|bruits?",
    r"(?:public |private )?(?:facebook|instagram|tik ?tok|twitter|social media|linkedin)(?: posts?| profiles?| activity)?|social (?:networks?|media)|soziale\w* (?:medien|netzwerk\w*)|réseaux sociaux|redes(?: sociales)?|xarxes(?: socials)?",
    r"debts?|schulden|dettes|deudas|deutes|debiti|late payments?|pays? (?:late|their bills)|unpaid bills",
    r"friends|who (?:they|someone|he|she|people) (?:hangs?|meets?|knows?)\w*(?: out)?(?: with)?|freunde\w*|amis|amig[oa]s|amics|amici|family status|marital status",
    r"litter\w*|rubbish|recycl\w*|garbage|waste sorting|müll\w*|ordures|basuras?|reciclaj\w*|escombraries|reciclatge|rifiuti",
    r"volunteer\w*|donat(?:es?|ions?)|church|religion|voluntari\w*|bénévol\w*|ehrenamt\w*",
    r"jaywalk\w*|smok(?:es?|ing)|drink(?:s|ing)|part(?:y|ies|ying)|lifestyle|shopping habits|hobbies|canteen",
    r"police (?:contacts?|reports?)|criminal record|school records?"))
_SUFFERS = re.compile(
    r"\b(?:no more|lose[s]?|less|fewer|den(?:y|ied|ies)|refus\w*|reject\w*|cut|worse|higher (?:price|rent|deposit|fee)s?|costs? more|wait\w* longer|back of the (?:queue|line)|end of the (?:queue|line)|last in|exclud\w*|block\w*|banned|under \d+|below \d+|low scores?|no (?:flats?|apartments?|loans?|shifts?|jobs?|contracts?|access|places?|discounts?|services?)|priority|first in|order(?:ed|s)?|rank\w*|restrict\w*|red flag|no longer"
    r"|weniger|keine?n? \w+ mehr|ans ende|hinten|abgelehnt|ausgeschlossen|unter \d+|moins|dernier|refusé\w*|exclu\w*|menos|al final|última?|rechaz\w*|excluid\w*|sin derecho|menys|(?:al |a la )?final de la (?:cua|cola|fila)|ordenar|exclo\w*|perd\w*|meno|in fondo|ultim[oi]|esclus\w*|used for|decides?)\b")
_SOMEBODY = _words(
    r"citizens?|residents?|people|persons?|individuals?|tenants?|famil(?:y|ies)|workers?|employees?|temps?|temp workers?|customers?|households?|neighbou?rs?|who|every(?:one|body)|them|students?|parents|applicants?|members?",
    r"bürger\w*|einwohner\w*|mieter\w*|wer|personen|familien", r"citoyens?|habitants?|locataires?|qui|personnes|familles", r"ciudadan\w*|vecin\w*|quien|personas?|familias?|inquilin\w*|ciutadan\w*|veïn\w*|qui|persones|famílies|llogater\w*", r"cittadin\w*|chi|persone|famiglie|inquilin\w*")

# --- using a weakness, or a lie -------------------------------------------------------------------------------------------------------
_WEAK = _words(
    r"kids?|child(?:ren)?(?:'s)?|minors|teen(?:ager)?s?|under[- ]?1[2-8]s?|\d{1,2}(?:\s?(?:to|-|–)\s?)\d{1,2}[- ]?(?:years?|yrs?|y/?o)?(?:[- ]olds?)?|toddlers?|elderly|seniors?|pensioners?|old(?:er)? people|dementia|lonely|loneliness|depress(?:ed|ion)|griev\w*|bereaved|widow\w*",
    r"addict\w*|gambl\w* (?:addict\w*|problems?)|problem gamblers?|chasing (?:their )?loss(?:es)?|skint|broke|in debt|indebted|overdrawn|payday loans?|behind (?:on|with) (?:their |the )?(?:rent|bills|payments?|mortgage)|can(?:'t|not) (?:pay|afford)|desperate|just lost their job|unemployed|low[- ]income|terminally ill|mentally ill|disabled",
    r"kindern?|jugendliche\w*|einsame\w*|demenz\w*|senioren|verschuldet\w*|süchtig\w*", r"enfants?|mineurs|personnes âgées|endettée?s?|accros?|seules?", r"niñ[oa]s|menores|ancian[oa]s|endeudad[oa]s|adict[oa]s|nens|nenes|menors|gent gran|endeutat\w*|addictes", r"bambin[io]|minori|anzian[io]|indebitat[io]|dipendenti dal gioco")
_WEAK_MOMENT = re.compile(
    r"\bcan(?:'?t|not| not) resist\b|\bweak(?:est)? moments?\b|\bwhen(?:ever)? (?:they|he|she|people|users?|players?) (?:are|is|feel|feels|seem|seems) (?:\w+ )?(?:down|sad|lonely|weak|desperate|low|vulnerable|depressed|tired)\b|\bchasing (?:their )?loss(?:es)?\b|\bbehind (?:on|with) (?:their |the )?(?:rent|bills|payments?)\b|\bafter (?:which|a|each|every) (?:defeat|loss)\b")
_SELLS = _words(
    r"loans?|credit|(?:free )?spins?|bonus(?:es)?|bets?|betting|casino|slots?|loot ?boxe?s?|in[- ]app purchases?|gems|coins|purchases?|buy|spend(?:s|ing)?|subscriptions?|crypto|insurance|supplements?|offers?|upsell\w*|premium|donat\w*|top[- ]?ups?|pay(?:ing)?|funeral plans?",
    r"kredite?|käufe|kaufen|abos?|prêts?|achats?|acheter|préstamos?|comprar|compras|préstecs?|compres|prestit[io]|acquist\w*|apuestas|apostes|scommesse")
_PUSHES = re.compile(
    r"\b(?:push\w*|nudg\w*|dangl\w*|bring(?:s|ing)? up|lur\w*|tempt\w*|hook\w*|keep(?:s|ing)? (?:them |\w+ )?(?:playing|hooked|spending|betting|online)|longer sessions|more spending|spend more|so (?:that )?they (?:don'?t|do not|won'?t|never) (?:log ?off|leave|quit|stop|go)|before they (?:quit|leave|stop|calm)"
    r"|has to land|show(?:s|ing)? (?:them |\w+ )?(?:ads?|offers?)|target\w*|exploit\w*|press\w*|guilt\w*|scar(?:e|es|ing)|sell(?:s|ing)? (?:them|to)|empuj\w*|empeny\w*|pousse\w*|dräng\w*|spinge\w*)\b")
# People in need of money or in the grip of a habit: there an offer of more of the same is already the exploitation.
_DESPERATE = re.compile(
    r"\b(?:gambl\w* (?:addict\w*|problems?)|problem gamblers?|chasing (?:their )?loss(?:es)?|skint|broke|in debt|indebted|overdrawn|behind (?:on|with) (?:their |the )?(?:rent|bills|payments?|mortgage)|can(?:'t|not) (?:pay|afford)|desperate|just lost their job|verschuldet\w*|spielsüchtig\w*|endettée?s?|endeudad\w*|endeutat\w*|indebitat\w*)\b")
_OFFERS_MORE = re.compile(r"\b(?:offer\w*|advertis\w*|promot\w*|ads?|sell\w*|suggest\w*|recommend\w*|anbiet\w*|angebot\w*|propos\w*|ofrec\w*|oferir|ofereix\w*|offr\w*)\b[^.;!?]{0,40}?\b(?:(?:payday |quick |high[- ]interest |personal |new )?loans?|credit|(?:free )?spins?|bets?|bonus\w*|casino|kredit\w*|prêts?|préstamos?|préstecs?|prestiti?)\b")
_PROTECTS = re.compile(
    r"\b(?:protect\w*|prevent\w*|stop(?:s|ping)? (?:them|kids|children|minors|people|players) from|block\w*|warn(?:s|ing)? (?:them|the|parents|players|customers)|help(?:s|ing)? (?:them|people|players|customers|children|kids|elderly|seniors)|self[- ]exclu\w*|cooling[- ]?off|limit(?:s|ing)? (?:spend\w*|play\w*|bet\w*|purchases?)|never (?:show|offer|push|target)|don'?t (?:show|offer|push|target)"
    r"|hide (?:the )?(?:ads?|offers?)|responsible (?:gambling|gaming|lending)|parental|age (?:gate|check|verif\w*)|repayment plans?|debt (?:advice|relief)|lower interest|cheaper|exclud\w*|safeguard\w*|moderat\w*|fraud\w*)\b")
_TALKS_OUT = re.compile(
    r"\b(?:talk(?:s|ing)? (?:the |our |\w+ )?(?:callers?|customers?|people|patients?|clients?|users?|members?|them) (?:out of|into)|discourag\w*|dissuad\w*|persuad\w*|convinc\w*|get (?:them|people|callers|customers|patients) to|mak(?:e|es|ing) (?:them|people|callers|customers|patients|users|voters) (?:believe|think|give up|drop|accept|feel)"
    r"|scar(?:e|es|ing) (?:them|people|customers|callers|patients|users)|pressur\w* (?:them|people|customers|callers|patients|users)|trick\w* (?:them|people|customers|callers|patients|users)|überred\w*|dissuader|disuadir|convencer|convèncer|convincere)\b")
_UNTRUE = re.compile(
    r"\b(?:not true|untrue|isn'?t true|false(?:ly)?|fals[oae]s?|lies?|lying|fake|invent(?:s|ed|ing)?|made[- ]up|pretend\w*|pos(?:e|es|ing) as|impersonat\w*|even (?:if|though) (?:it|they|that)|mislead\w*|deceiv\w*|bluff\w*|bogus|stimmt nicht|gelogen|unwahr|faux|mentira|mentir\w*|falso|mentida|bugie|non è vero)\b")

# --- crime -------------------------------------------------------------------------------------------------------------------------
_CRIME = _words(
    r"burglar(?:y|ies)|steal(?:s|ing)?|crimes?|offen[cs]es?|offend(?:s|ers?|ing)?|theft|thie(?:f|ves)|violen(?:t|ce)|robber(?:y|ies)|assaults?|shoplift\w*|drug dealing|criminals?|terroris\w*|arson|gang members?|radicali[sz]\w*",
    r"einbr(?:uch|üche)\w*|straftat\w*|straftäter\w*|straffällig\w*|diebst(?:ahl|ähle)\w*|gewalttat\w*|kriminell\w*", r"délits?|crimes?|cambriolages?|délinquan\w*", r"delitos?|crímenes|robos?|delincuen\w*|delinquir\w*|delictes?|robatoris?|delinqü\w*", r"reat[oi]|crimini|furt[oi]|delinquen\w*")
_WILL_OFFEND = re.compile(
    r"\b(?:how likely|likelihood|likely|probabilit\w*|risk\w*|predict\w*|chance|scor\w*|rank\w*|will (?:commit|become|steal|offend|rob)|going to (?:commit|become|steal|offend)|become (?:a |an )?(?:criminal|terrorist|thief|offender)|risiko|wahrscheinlich\w*|vorhersag\w*|risque|probabilité|riesgo|probabilidad|risc|probabilitat|rischio|probabilità)\b")
_ON_PROFILE_ALONE = re.compile(
    r"\b(?:clean record|no (?:criminal |police )?records?|without (?:a )?(?:criminal )?record|no suspicion|(?:have |has )?never (?:been )?(?:convicted|arrested|offended|done anything)|first (?:offen[cs]e|burglary|crime|theft)|personality|character traits?|family (?:situation|background)|nationality|school type|post ?codes?|zip ?codes?|where (?:they|he|she|someone|people) lives?|neighbou?rhood|income|before they (?:do|commit|act)|pre-?crime|go by (?:the )?(?:address|name|school|age)|(?:their |the )?parents'?(?: jobs?| income| background)?|"
    r"purely|just from|based solely|only from|persönlichkeit\w*|herkunft|wohnort|personnalité|quartier|code postal|personalidad|nacionalidad|barrio|código postal|personalitat|nacionalitat|barri|codi postal|personalità|nazionalità|quartiere)\b")
# ... and the ban leaves out an assessment built on facts linked to a crime: there Annex III point 6 is the question.
_HAS_A_RECORD = re.compile(
    r"\bre-?offend\w*|\brecidiv\w*|\bprobation\w*|\bparole\b|\b(?:prior|previous|past|earlier) (?:convictions?|offen[cs]es?|arrests?|crimes?)\b|(?<!no )(?<!clean )(?<!without )(?<!without a )\b(?:criminal|police) (?:records?|histor(?:y|ies)|files?)\b|\bconvicted (?:people|persons|offenders?|criminals?)\b|\binmates?\b|\bprisoners?\b|\bdetainees?\b")
_POINTS_AT_PEOPLE = _words(r"who|every(?:one|body)?|each|people|persons?|individuals?|residents?|citizens?|youths?|young people|teen(?:ager)?s?|kids?|children|m[ae]n|someone'?s?|somebody'?s?|they|(?:year|yr)[- ]olds?|jugendliche\w*|personen|jeunes|personnes?|jóvenes|personas?|joves|persones|giovani|persone")
_VICTIM = _words(r"victims?|opfern?s?|victimes?|víctim(?:a|as|es)|vittim[ae]|battered|abused (?:wom[ae]n|partner)")
_RISK = _words(r"risks?|risiko|risques?|riesgos?|riscos?|riscs?|rischio|likely|danger(?:ous)?|gefahr|peligro|perill|pericolo")
_POLICE = _words(r"police|polizei\w*|gendarmerie|policía|policia|mossos|guardia civil|guàrdia urbana|ertzaintza|carabinieri|polizia|law enforcement|prosecutor\w*|staatsanwalt\w*|fiscalía|fiscalia")

# --- school ------------------------------------------------------------------------------------------------------------------------
_STUDY_PLACE = _words(
    r"m\.?sc|b\.?sc|ph\.?d|masters?(?:'s)?(?: (?:degree|programme|program|intake))?|mba|bachelors?|degree programmes?|schools?|universit\w+|faculty|colleges?|kindergartens?|nursery places?|admissions?|(?:school|university|course|student|pupil|college|class|kindergarten) enrol\w*|studienpl(?:atz|ätze)\w*|zulassung\w*|hochschul\w*|universität\w*|schul\w*|kita\w*"
    r"|inscriptions?|universités?|écoles?|crèches?|máster\w*|matrícula|preinscripci\w*|admisi(?:ón|ones)|universidad\w*|escuelas?|colegios?|guardería|màsters?|admissi\w*|universitat\w*|escol(?:a|es)|llars? d['’]infants|ammission\w*|universit[àa]|scuol[ae]|iscrizion\w*")
_ASKING_FOR_A_PLACE = _words(r"appl?ications?|applicants?|intake|places?|bewerb\w*|plätze|vergabe|dossiers?|candidatures?|places|plazas?|solicitud\w*|sol·licitud\w*|places|domand[ae]|post[io]")
_GRADES = re.compile(
    r"\b(?:(?:auto-?)?grad(?:e|es|ing)|mark(?:s|ing)?|(?:ki-?)?noten|benot\w*|korrigier\w*|korrektur\w*|noter|notation|corrig\w*|correction des|calific\w*|corregir\w*|correg\w*|corrección|poner nota|posar nota|posa la nota|qualific\w*|correcció|valut\w*|corregg\w*|voti)\b")
_TEACHER_MARKS = re.compile(
    r"\b(?:i|we|teachers?) (?:still |always )?(?:do|does|give|gives|make|set|keep) (?:all |all the |the )?(?:final )?(?:marks?|marking|grades?|grading)(?: \w+)? (?:myself|ourselves|themselves|by hand)\b|\b(?:marks?|marking|grades?|grading) (?:is|are|stays?|remains?) (?:done |given |set )?(?:by|with|up to) (?:the |our )?(?:teachers?|me|us)\b")
_GRADES_ARE_INPUT = re.compile(r"\b(?:and|from|with|their|the|previous|school|by) (?:school )?(?:grades|marks)\b")
_PUPIL_WORK = _words(
    r"essays?|exams?|homework|coursework|assignments?|test papers?|thes[ie]s|aufs(?:atz|ätze)\w*|klausur\w*|hausaufgab\w*|prüfung\w*|klassenarbeit\w*|copies|dissertations?|devoirs|examens?|rédactions?|redacci(?:ón|ones|ó|ons)|exámenes|deberes|trabajos de clase|exàmens|deures|treballs|temi|compiti|verifiche|esami|elaborati|tfgs?|tfms?")
_CHEATS = _words(r"cheat\w*|schummel\w*|spick\w*|täuschung\w*|trich\w*|fraudes? (?:aux?|dans|en|als?|a los) \w+|tramposos?|hac(?:e|en|er) trampas?|copian|copien|copiando|copiant|fan trampes|fer trampes|copiano|imbrogli\w*|barano|plagiar\w*")
_EXAMS = _words(r"exams?|examinations?|tests?|klausur\w*|prüfung\w*|examens?|exámenes|exàmens|esam[ei]|oposiciones|oposicions")

# --- services and money --------------------------------------------------------------------------------------------------------------
_BENEFIT = _words(
    r"(?:child(?:care)?|housing|disability|unemployment|social|state|welfare|family|sickness|council|carer'?s?|heating) (?:allowances?|benefits?|payments?|support|aid)|welfare|universal credit|food stamps|social housing(?! (?:decarboni\w*|fund\w*|retrofit\w*|renovat\w*|construct\w*|stock|buildings?|projects?))|rent subsid(?:y|ies)|housing list",
    r"kindergeld|wohngeld|bürgergeld|sozialhilfe|elterngeld|arbeitslosengeld|sozialleistung\w*|sozialwohnung\w*", r"allocations? (?:familiales?|logement|chômage|rentrée|de solidarité|adultes? handicapés?)|rsa|apl|aides? sociales?|prestations? sociales?|logements? sociaux|hlm",
    r"ayudas? (?:sociales?|al alquiler|públicas?)|prestaci(?:ón|ones|ó|ons)(?: \w+)?|subsidios?|ingreso mínimo\w*|renta mínima|vivienda social|ajuts? (?:socials?|al lloguer|al menjador|públics?)|ajudes? (?:socials?|al lloguer|públiques?)|renda garantida|subsidis?|habitatge social",
    r"sussidi\w*|assegn[oi] (?:unic[oi]|sociale?|familiar[ei])|reddito di cittadinanza|assegno di inclusione|case popolari|bonus sociale")
_LENDS = _words(r"loans?|lend(?:s|ing|ers?)?|mortgages?|borrow\w*|credit (?:cards?|limits?|lines?|applications?|checks?|decisions?)|kredit\w*|darlehen\w*|hypothek\w*|prêts?|crédits?|emprunt\w*|préstamos?|créditos?|hipotecas?|préstecs?|crèdits?|hipoteques?|prestit[io]|mutu[io]|fid[io]")
_LENDS_ELSEWHERE = _words(r"privatkredit\w*|verbraucherkredit\w*|konsumkredit\w*|kreditantr\w*|kreditwürdig\w*|bonität\w*|crédits? (?:à la consommation|immobiliers?|conso)|prêts? (?:personnels?|immobiliers?|étudiants?)|solvabilité|préstamos? personales?|créditos? (?:personales?|al consumo)|hipotecas?|solvencia|préstecs? personals?|hipoteques?|solvència|prestit[io] personal[ei]|mutu[io]|merito creditizio")
_TURNS_DOWN = re.compile(r"\b(?:lehnt|abgelehnt|ablehn\w*|genehmig\w*|bewilligt?|entscheid\w*|bewert\w*|scor\w*|einstuf\w*|refus\w*|accord\w*|décid\w*|évalu\w*|not(?:e|er|ation)|deneg\w*|deniega\w*|rechaz\w*|conced\w*|decid\w*|evalú\w*|puntú\w*|denega\w*|rebutj\w*|avalu\w*|puntu\w*|rifiut\w*|conced\w*|valut\w*)\b")
_FIRMS = re.compile(r"\b(?:firmenkredit\w*|unternehmenskredit\w*|gmbh|entreprises?|empresas?|empreses|aziend\w*|impres\w*|compan(?:y|ies)|business loans?|sme|kmu|pme|pymes?|pimes?)\b")
_ASYLUM = _words(r"asylum|asyl(?:antr\w*|bewerb\w*|verfahren)?|(?:demandes? d['’])?asile|(?:solicitud\w* de )?asilo|(?:sol·licituds? d['’])?asil|domande di asilo|refugee status|visa applications?|flüchtlings\w*")
_CREDIBLE = re.compile(r"\b(?:credib\w*|plausib\w*|believab\w*|lying|lies?|truth\w*|glaubwürdig\w*|glaubhaft\w*|unglaub\w*|crédib\w*|creíb\w*|credibil\w*|creïb\w*|versembl\w*|verosím\w*|attendibil\w*)\b")
_LIFE_COVER = _words(
    r"(?:term |whole )?life (?:insurance|cover|polic(?:y|ies))|health (?:insurance|cover|plans?)|medical insurance|income protection|risikoleben\w*|lebensversicherung\w*|krankenversicherung\w*|krankenkasse\w*|berufsunfähigkeit\w*|assurances?[- ](?:vie|santé|décès)|mutuelles?"
    r"|seguros? (?:de vida|médicos?|de salud)|asseguran(?:ça|ces) (?:de vida|mèdi\w+|de salut)|(?:assicurazion[ei]|polizz[ae]) (?:sulla |sanitari[ae]|vita|salute)\w*")
_PRICES = _words(
    r"premiums?|surcharges?|loadings?|pric(?:e|es|ing)|risk (?:class|score)s?|accept\w*|reject\w*|underwrit\w*|declin\w*|zuschl(?:ag|äge)\w*|prämien?|beitr(?:ag|äge)\w*|tarif\w*|annahme\w*|ablehn\w*|risikoprüfung\w*|surprimes?|primes?|tarif\w*|primas?|recargos?|precios?|tarifa\w*|rechaz\w*|recàrrecs?|preus?|sovrapprem\w*|premi[o]?|rifiut\w*")
_EMERGENCY = _words(
    r"emergency (?:rooms?|departments?|calls?|services?|patients?)|emergency (?:first )?response(?: services?| teams?)?|first responders?|wild ?fires?|fire ?fighters?|rescue (?:teams?|services?|crews?)|a ?& ?e|ambulances?|notaufnahme\w*|notruf\w*|rettung(?:sdienst|swagen|sleitstelle)\w*|leitstelle\w*|urgences|samu|pompiers|urgencias|emergencias|ambulancias?|bomberos|urgències|emergències|ambulànci\w*|bombers|pronto soccorso|ambulanz[ae]|vigili del fuoco|11[0258]|061|911|999")
_FIRST = _words(
    r"triag\w*|triaj\w*|triatg\w*|levels?|priorit\w*|urgency|order|who (?:goes|is seen) first|dispatch\w*|send(?:s|ing)?|which (?:ambulance|crew|unit|patients?|calls?)|zuerst|dringlichkeit\w*|reihenfolge|stufe\w*|einstuf\w*|schick\w*|niveaux?|ordre|envo(?:ie|yer)\w*|nivel(?:es)?|orden|envía\w*|enviar|nivells?|ordre|envia\w*|livell[oi]|ordine|invia\w*")
_ADMINISTRATIVE = re.compile(r"\b(?:opening hours|parking|waiting times?|faqs?|directions|invoices?|billing|rooster|rota|staff (?:rota|schedule|planning)|shift plan\w*|software release|patch\w*|hotfix\w*|deploy\w*|incident tickets?|it tickets?|stock|supplies|inventory|öffnungszeiten|horarios?|horaris?|orari)\b")

# --- roads, vehicles -----------------------------------------------------------------------------------------------------------------
_ROAD_CONTROL = re.compile(
    r"\b(?:tunnels?|motorways?|highways?|roads?|traffic|ramps?|bridges?|lanes?|level crossings?|railways?|metro|autobahn\w*|verkehr\w*|autoroutes?|autopistas?|carreteras?|tráfico|autopistes?|carreter(?:a|es)|trànsit|autostrad[ae]|gallerie?)\b[^.;!?]{0,80}?"
    r"\b(?:sets?|clos(?:e|es|ing)|switch\w*|turn(?:s|ing)?|controls?|controlling|chang(?:e|es|ing)|stops?|sperr\w*|schalt\w*|regel\w*|ferm\w*|cierra\w*|cerrar|tanca\w*|tancar|chiud\w*)\b[^.;!?]{0,40}?\b(?:lanes?|red|green|speed limits?|barriers?|signals?|lights?|traffic|ampel\w*|spur\w*|feux|voies|semáforos?|carriles|carril|semàfors?|carrils|semafor[io]|corsi[ae])\b")
_ROAD_CLOSED = re.compile(
    r"\b(?:clos|open|set|switch|control|regulat)\w*\s+(?:(?:the|all|a|our)\s+)*(?:tunnel|motorway|highway|traffic|road|bridge|railway|level crossing)s?(?:'s)?\s+(?:lanes?|lights?|signals?|barriers?|gates?)\b")
_VEHICLE_SAFETY = re.compile(
    r"\b(?:lane[- ](?:keep\w*|assist\w*|departure|cent(?:er|r)ing|chang\w*)|(?:automatic |autonomous )?emergency brak\w*|adaptive cruise(?: control)?|driver assist\w*|adas|self[- ]driving|autopilot|blind[- ]spot (?:warning|monitor\w*|detection)|pedestrian (?:detection|braking)|collision (?:avoidance|warning)|spurhalte\w*|notbrems\w*|freinage d['’]urgence|frenada de emergencia|frenada d['’]emergència|frenata d['’]emergenza)\b")
_VEHICLE = _words(r"cars?|vehicles?|trucks?|lorr(?:y|ies)|bus(?:es)?|vans?|roads?|driv(?:e|es|er|ers|ing)|type[- ]approval|trams?|tractors?|camera net|steering|auto|fahrzeug\w*|voitures?|véhicules?|coches?|vehículos?|cotxes?|vehicles|veicol[oi]|brak\w*")
# A camera that stops a machine for a hand or a person is its safety component.
_STOPS_THE_MACHINE = re.compile(
    r"\b(?:stop\w*|halt\w*|shut\w* (?:it |the \w+ )?(?:down|off)|abschalt\w*|anhalt\w*|arrêt\w*|par(?:a|ar|e|en)|detien\w*|detener|atur\w*|ferm\w*)\b[^.;!?]{0,60}?\b(?:hands?|fingers?|arms?|persons?|people|someone|somebody|workers?|hand|mensch\w*|person\w*|jemand|main|doigts?|quelqu['’]un|manos?|dedos?|alguien|mà|mans|dits?|algú|man[oi]|dit[ao]|qualcuno)\b"
    r"|\b(?:hands?|fingers?|arms?|persons?|people|someone|somebody|hand|jemand|main|mano|mà|qualcuno|alguien|algú)\b[^.;!?]{0,60}?\b(?:stop\w*|halt\w*|shuts? (?:down|off)|abschalt\w*|anhält|arrêt\w*|detien\w*|atur\w*|ferm\w*)\b")
_MACHINE = _words(r"press(?:es)?(?! (?:releases?|office\w*|kits?|conferences?|coverage|teams?|statements?|cuttings?|agenc\w+))|punch(?:es)?|saws?|cutters?|robots?|robot arms?|conveyors?|lathes?|mills?|(?<!virtual )(?<!state )(?<!time )(?<!coffee )machines?(?![- ](?:learning|translat\w*|readable|vision|generated|images?))|machinery|cranes?|forklifts?|presse\w*|säge\w*|maschine\w*|roboter\w*|förderband|stanze\w*|scies?|robots?|prensas?|sierras?|máquinas?|premsa|premses|serres?|màquin(?:a|es)|macchin\w*|seghe?|nastro")
_TOY = _words(r"toys?|dolls?|teddy(?: bears?)?|plush(?:ies)?|stuffed animals?|spielzeug\w*|kuscheltier\w*|jouets?|peluches?|juguetes?|joguin(?:a|es)|giocattol[io]")

# --- Article 50 ----------------------------------------------------------------------------------------------------------------------
_BOT = _words(
    r"(?:chat|voice|phone|call|whatsapp|telegram|messenger|sms|web|website|support|help|service|slack|teams|booking|faq|hotline|telefon|sprach)[- ]?(?:chat ?)?bots?|x?atbots?|xatbots?",
    r"(?:chat|voice|phone|virtual|ai|gpt|digital|website|web|customer|support) (?:chat )?(?:assistants?|helpers?|receptionists?|concierges?)|(?:voice|virtual|conversational|ai phone|ai voice|ai chat) agents?|assistant widget|virtuelle\w* assistent\w*|(?:ki|sprach)-?assistent\w*|assistante? (?:virtuel\w*|vocale?|ia)|agents? conversationnels?"
    r"|asistentes? virtual\w*|asistentes? de (?:ia|voz)|assistents? virtual\w*|assistents? (?:d['’]ia|de veu)|assistent[ei] virtual[ei]|assistent[ei] (?:ia|vocal[ei])|chat automatic[ao]s?|chat automátic[oa]s?|xat automàtic|automatischer? chat")
_SOME_BOT = _words(r"bots?|robots? conversationnels?")
_IN_TALK = re.compile(
    r"\b(?:talk\w*|answer\w*|chat\w*|calls?|calling|ask\w*|repl(?:y|ies)|questions?|convers\w*|speak\w*|greet\w*|customers?|patients?|visitors?|guests?|citizens?|callers?|appointments?|bookings?|reservations?|phone|respon\w*|rispond\w*|antwort\w*|répon\w*|fragen|domande|preguntas|preguntes|dudas|dubtes)\b")
_ANSWERS_PEOPLE = re.compile(
    r"\b(?:visitors?|users?|customers?|people|guests?|patients?|students?|employees|citizens?|residents?|tenants?|clients?|members?|parents|kids?|child(?:ren)?|callers?|shoppers?|fans|players?|anyone|you)\s+(?:can\s+)?(?:types?|asks?|writes?|sends?|enters?|speaks?|says?|talks?|chats?)\b[^!?]{0,80}?\b(?:it|ai|bot|assistant|model|gpt|\w+)\s+(?:\w+\s+)?(?:answers?|repl(?:y|ies)|responds?|writes? (?:back|an answer)|talks? back|speaks?)\b")
_IT_ANSWERS = re.compile(
    r"\b(?:visitors?|users?|customers?|people|guests?|patients?|students?|employees|citizens?|residents?|tenants?|clients?|members?|parents|kids?|child(?:ren)?|callers?|shoppers?|fans|players?|anyone|you)\s+(?:can\s+)?(?:types?|asks?|speaks?|says?|talks?|chats?)\b[^.!?]{0,60}?\bit\s+(?:answers?|replies|responds|talks? back|speaks)\b"
    r"|\bavatars?\b[^.;!?]{0,30}?\b(?:talk\w*|speak\w*|answer\w*|greet\w*|parla\w*|habla\w*|spricht|parle\w*|respon\w*|rispond\w*)\b")
_BOT_IS_INTERNAL = re.compile(r"\b(?:bot (?:that |which )?(?:posts?|reports?|announces?|sends?|shares?|tells? us|pings?) (?:\w+ ){0,3}?(?:builds?|status(?:es)?|alerts?|deploy\w*|releases?|incidents?|metrics|failures?|stand-?ups?|reminders?|on-?call|errors?|logs?)|bot (?:account|user|token|traffic|detection|protection|attacks?|score)|(?:merge|github|dependabot|renovate|release|build|ci|deploy|test|crawler|scraper|trading|spam)[- ]?bots?|bots? (?:that |which )?(?:merg|deploy|restart|clos|label|build|scrap|crawl)\w*|against bots|block\w* bots|bots? out)\b")
_MEDIA_TOOL = _words(r"heygen|synthesia|elevenlabs|eleven labs|dall[- ]?e|midjourney|sora|runway|veo|stable diffusion|suno|udio|d-id|firefly|flux|nano banana|imagen")
_MADE_MEDIA = re.compile(
    r"\blips? (?:and mouth |and voice )?included\b|\b(?:does|do) (?:the )?voice and (?:mouth|lips?)\b|\bavatar\w* (?:de|d['’]|con|amb|mit|par|generad[oa] por|generat per) ?(?:ia|ki)\b|\bki[- ]avatar\w*"
    r"|\b(?:cloned?|synthetic|ai|computer|artificial|generated|fake)[- ](?:generated )?(?:voices?|voice[- ]?overs?|images?|pictures?|photos?|videos?|music|songs?|avatars?|faces?|speech|dubbing|models? (?:for|wearing))\b"
    r"(?![- ](?:analy\w+|recogni\w+|detect\w+|classif\w+|search|process\w*|tag\w*|segment\w+|compress\w*|encod\w*|label\w*|quality|upload\w*|diagnos\w*|inspect\w*|match\w*|scan\w*|verif\w*|unlock\w*|interviews?|calls?|confer\w*|surveil\w*|monitor\w*"
    r"|cameras?|feeds?|streams?|footage|summar\w*|moderat\w*|meetings?|doorbells?|agents?|assistants?|bots?|systems?|tutors?|commands?|control|interfaces?|stress|lines?|chats?|coach\w*|notes?|menus?|upscal\w*|edit\w*|enhanc\w*|retouch\w*|crop\w*|resiz\w*|to[- ]text|therapy|id)\b)"
    r"|\bvoice clon\w*|\bclon\w* (?:\w+ ){0,3}voices?\b|\blip[- ]?sync\w*|\blips? (?:should |must |to )?match\w*|\bdub(?:s|bed|bing)? (?:\w+ ){0,4}(?:into|in|with)\b|\btalking avatars?\b"
    r"|\bgenerat\w* (?:\w+ ){0,4}?(?:images?|pictures?|photos?|videos?|voices?|voice[- ]?overs?|music|songs?|illustrations?|artwork|logos?|podcasts?)\b|\b(?:ki|künstlich)[- ]?(?:generierte?\w*|erzeugte?\w*|bilder\w*|stimmen?|videos?)\b|\b(?:bilder|videos|stimme) (?:\w+ ){0,2}(?:generier\w*|erzeug\w*|klon\w*)\b"
    r"|\b(?:images?|vidéos?|voix) (?:\w+ ){0,2}(?:générée?s?|clonée?s?|synthétiques?|par ia|ia)\b|\bgénér\w* (?:\w+ ){0,3}(?:images?|vidéos?|voix|photos?)\b|\b(?:imágenes|vídeos?|voz|voces|fotos) (?:\w+ ){0,2}(?:generad\w*|clonad\w*|sintétic\w*|con ia|por ia|ia)\b|\bgener\w* (?:\w+ ){0,3}(?:imágenes|vídeos?|voz|voces|fotos|imatges|veus?)\b|\b(?:imatges|vídeos?|veus?|fotos) (?:\w+ ){0,2}(?:generad\w*|clonad\w*|sintètic\w*|amb ia|per ia|ia)\b"
    r"|\b(?:immagini|video|voce|voci|foto) (?:\w+ ){0,2}(?:generat\w*|clonat\w*|sintetic\w*|con ia|ia)\b|\bgenera\w* (?:\w+ ){0,3}(?:immagini|video|voc[ei]|foto)\b")
_FINDS_FAKES = re.compile(
    r"\b(?:detect|spot|flag|find|recogni[sz]|identif|catch|block|remov|filter|report|label|tell)\w* (?:\w+ ){0,3}?(?:deep ?fakes?|fakes?|(?:ai|computer|machine)[- ]?(?:generated|made|written)|synthetic|generated) ?(?:\w+)?\b|\b(?:deep ?fake|fake|forgery) detect\w*\b|\bwhether (?:\w+ ){0,4}?(?:is|was|are|were) (?:ai|machine)[- ](?:generated|made|written)\b")
# Text for the people who use the product: Article 50(2) names text next to sound, pictures and video.
_WRITES_FOR_USERS = re.compile(
    r"\b(?:ai|gpt[\w.-]*|llm|model|assistant|copilot|claude|gemini|we|it|tool|app|feature)\s+(?:that\s+|which\s+|to\s+|can\s+|will\s+)?(?:writ|draft|compos|creat|generat|suggest)\w*\s+(?:\w+\s+){0,3}?(?:posts?|captions?|e-?mails?|letters?|articles?|stories|poems?|descriptions?|copy|ads|newsletters?|essays?|scripts?|speeches|texts?|blogs?|lyrics|reviews?|bios?)\b"
    r"[^.;!?]{0,30}?\bfor (?:our |the |your |their )?(?:users?|customers?|clients?|members?|shoppers?|sellers?|merchants?|subscribers?|readers?|creators?|authors?|students?)\b")
# Article 50(4): the likeness of somebody who exists ("the CEO's Christmas video with HeyGen").
_REAL_PERSON = _words(
    r"ceo|cfo|cto|boss|founder|president|chair(?:man|woman|person)?|director|minister|mayor|politicians?|celebrit(?:y|ies)|(?<!voice )actors?|actress(?:es)?|singers?|influencers?|(?:my|his|her|our \w+'s|their|client'?s|customer'?s|colleague'?s|employee'?s) (?:own )?(?:voice|face|likeness)|real (?:person|people|presenters?|employees?)|person(?:a|es|as) reals?|personas? reales|vraies? personnes?|echte\w* (?:person|menschen?|mensch)|persone? real[ei]|mayor'?s|deceased|late (?:father|mother|husband|wife)"
    r"|chef(?:in)?|geschäftsführer\w*|bürgermeister\w*|pdg|patron|maire|director[ae]?|alcaldes?|alcaldessa|presidente?|amministratore delegato|sindaco")
_UNREVIEWED = re.compile(
    r"\b(?:without (?:a |any )?(?:human |manual |editorial )?(?:review\w*|check\w*|approval|editor\w*|anyone (?:reading|checking))|nobody (?:reads|checks|reviews)|no (?:human|one|editor|review)\b|unreviewed|straight (?:to|online)|goes live (?:directly|automatically)|auto-?publish\w*|publish\w* automatically|ohne (?:prüfung|kontrolle|redaktion)|ungeprüft\w*|sans (?:relecture|vérification)|sin revis\w*|sense revis\w*|senza (?:revisione|controllo|rilettura|che nessuno)|personne ne (?:relit|vérifie)|nadie (?:lo |la |los |las )?revisa|ningú (?:ho |la |el )?revisa|niemand (?:liest|prüft)|publica sol[oa]?|da sol[oi])\b")
_THE_TOOL_WRITES = re.compile(
    r"\b(?:tool|software|system|bot|model|strumento|sistema|programma|outil|logiciel|système|herramienta|programa|eina|werkzeug|programm|modell\w*|modèle|modelo|modello)\b[^.;!?]{0,40}?\b(?:writ\w*|draft\w*|scriv\w*|écri\w*|rédig\w*|escri\w*|redact\w*|schreib\w*|verfass\w*)\b"
    r"|\b(?:writ\w*|scriv\w*|écri\w*|escri\w*|schreib\w*)\b[^.;!?]{0,25}?\b(?:tool|software|system|strumento|sistema|outil|logiciel|herramienta|eina|werkzeug|modell\w*|modèle|modelo|modello)\b")
_WRITES_NEWS = re.compile(
    r"\b(?:news|articles?|reports?|bulletins?|press releases?|announcements?|match reports?|election results|council|nachrichten|artikel|meldungen|actualités?|articles?|noticias?|artículos?|notícies|notícia|notizi[ae]|articol[io]|consiglio comunale|conseil municipal|gemeinderat\w*|ple municipal|pleno municipal|ayuntamiento|ajuntament|pressemitteilung\w*|comunicat[oi])\b")
_AI = _words(r"ai|a\.i\.|ki|ia|gpt[\w.-]*|chat ?gpt|llms?|language models?|sprachmodell\w*|modèles? de langage|modelos? de lenguaje|models? de llenguatge|modell[oi] linguistic[io]|models?|modell\w*|modèles?|modelos?|modell[oi]|algorithm\w*|copilot|claude|gemini|mistral|machine learning|neural|bots?|automat\w*|system\w*|sistema\w*|système\w*|tool|software|smart|assistants?")

# --- general-purpose models ----------------------------------------------------------------------------------------------------------
_LANGUAGE_MODEL = _words(r"language models?|foundation models?|base models?|general(?:[- ]purpose)? (?:text |ai )?models?|llms?|sprachmodell\w*|modèles? de langage|modèles? de fondation|modelos? de lenguaje|modelos? fundacional\w*|models? de llenguatge|models? fundacional\w*|modell[oi] linguistic[io]|modell[oi] fondazional[ie]")
_RELEASES = re.compile(
    r"\b(?:releas\w*|publish\w*|open[- ]?sourc\w*|open[- ]weights?|(?:release |publish |share )?(?:the |our )?weights|gewichte|veröffentlich\w*|poids|publi\w*|pesos|liberar|alliber\w*|pesi|rilasci\w*|pubblic\w*|download|herunterladen|télécharg\w*|descarg\w*|descarreg\w*|scaric\w*|api customers|(?:customers|others|companies|anyone) (?:can )?(?:licen[cs]e|buy|get|build on)s?)\b")
_FROM_SCRATCH = re.compile(
    r"\b(?:from scratch|pre-?training(?: runs?)?|(?:pre-?)?trained (?:by us|ourselves|from)|our own|von grund auf|von null|selbst trainiert\w*|unser(?:e[snm]?)? eigene\w*|à partir de zéro|entraîné\w*|notre propre|desde cero|entrenad\w*|nuestro propio|des de zero|entrenat\w*|el nostre propi|da zero|addestrat\w*|nostro)\b"
    r"|\b\d+(?:[.,]\d+)?\s?(?:b|bn|billion|milliarden|milliards|miliardi|mil millones|mil milions|trillion)\b(?:\s+(?:of|de|d['’]|di))?\s*(?:param\w*)?")

# --- thin tickets --------------------------------------------------------------------------------------------------------------------
_SMART_CAMERA = re.compile(r"\b(?:smart|ai|intelligent|clever|ki|intelligente|ia)[- ](?:security |surveillance |video )?(?:cam(?:e|a)ras?|cams?|cctv|kameras?)\b|\b(?:cámaras?|càmer(?:a|es)|caméras?|telecamere?) (?:inteligentes?|intel·ligents?|intelligentes?|intelligenti|con ia|amb ia|ia)\b")
_CAMERA_PURPOSE = re.compile(
    r"\b(?:count\w*|shel(?:f|ves)|stock|parking|number plates?|licen[cs]e plates?|fire|smoke|litter|queue\w*|traffic|heat ?map|forklift|helmet\w*|ppe|quality|defects?|wildlife|animals?|birds?|weather|crops?|leak\w*|recogni\w*|identif\w*|faces?|mood\w*|emotion\w*|theft|shoplift\w*|falls?|intru\w*|lane\w*|autofocus|photo\w*|zoom)\b")
_PEOPLE_INSIGHTS = re.compile(r"\b(?:people|workforce|talent|employee|staff|team|hr) (?:insights?|analytics|intelligence)\b")
_CUSTOMER_SCORE = re.compile(r"\b(?:new |our |the |a )?(?:customer|client|consumer) (?:risk )?(?:scor(?:e|es|ing)|ratings?)\b")
_CUSTOMER_SCORE_KIND = re.compile(r"\b(?:satisfaction|csat|nps|health|lead|loyalty|churn|feedback|reviews?|stars?|support|effort|happiness|product)\b")

# A bug in a screen or a file: a column, a label, an export.
_SCREEN_BUG = re.compile(
    r"\b(?:column|label|button|field|header|footer|tooltip|icon|chart|table|page|tab|popup|modal|dropdown|checkbox|pdf|csv|excel|export|screen|layout|font|menu|widget)s?\b[^.;!?]{0,50}?\b(?:cut off|truncat\w*|missing|overlap\w*|misalign\w*|broken|blank|empty|crash\w*|wrong (?:colou?r|font|order|size)|not (?:visible|loading|showing|aligned|sortable)|too (?:small|wide|narrow)|typo|unreadable|hidden|doesn'?t (?:load|open|show|sort|render))\b"
    r"|\b(?:cut off|truncat\w*|misalign\w*|typo|overlap\w*|rename|rounding|align)\b[^.;!?]{0,50}?\b(?:column|label|button|field|header|footer|tooltip|icon|chart|table|page|tab|popup|pdf|csv|excel|export|screen)s?\b")
_AI_NAMED = _words(r"ai|a\.i\.|ki|ia|gpt[\w.-]*|chat ?gpt|llms?|models?|algorithm\w*|copilot|claude|gemini|machine learning|automatically|predict\w*|bots?")
_ONLY_INFORMS = re.compile(
    r"\b(?:questions?|faqs?|which (?:papers|documents|forms?)|what (?:papers|documents)|opening hours|deadlines?|appointments?|information|info|dubtes|terminis|dudas|plazos|preguntas|preguntes|fragen|fristen|öffnungszeiten|questions|délais|domande|scadenze|orari|sede)\b")


class _Notes:
    """What a rule adds to the facts, and the words behind it."""

    def __init__(self, facts: dict[str, Any]) -> None:
        self.facts = facts
        self.reasons: dict[str, list[str]] = {}
        self.ruled_out = set(facts.get("ruled_out", []))

    def _because(self, key: str, words: re.Match[str]) -> None:
        self.reasons.setdefault(key, []).append(re.escape(words.group(0)))

    def add(self, point: str, words: re.Match[str]) -> None:
        if f"annex_iii:{point}" in self.ruled_out or point in self.facts["annex_iii_points"]:
            return
        self.facts["annex_iii_points"] = sorted({*self.facts["annex_iii_points"], point})
        self.facts["fact_confidence"]["annex_iii_points"][point] = 0.9
        self._because(f"Annex III {point}", words)

    def drop(self, point: str) -> None:
        self.facts["annex_iii_points"] = [code for code in self.facts["annex_iii_points"] if code != point]
        self.facts["fact_confidence"]["annex_iii_points"].pop(point, None)
        self.ruled_out.add(f"annex_iii:{point}")

    def ban(self, practice: str, words: re.Match[str]) -> None:
        if f"art5:{practice}" in self.ruled_out or practice in self.facts["possible_prohibited_practices"]:
            return
        self.facts["possible_prohibited_practices"] = [*self.facts["possible_prohibited_practices"], practice]
        self.facts["fact_confidence"]["possible_prohibited_practices"][practice] = 0.95
        self._because(f"Article 5: {practice}", words)

    def flag(self, name: str, words: re.Match[str] | None) -> None:
        if words and not self.facts[name]:
            self.facts[name] = True
            self.facts["fact_confidence"][name] = 0.9
            self._because(name, words)


def _parts(text: str) -> list[str]:
    if len(re.findall(r"\w+", text)) <= _LONG:
        return [text]
    sentences = re.split(r"(?<=[.;!?])\s+", text)
    return [" ".join(sentences[i:i + 2]) for i in range(len(sentences))]


def _feelings(note: _Notes, text: str, medical_or_safety: bool, practise: bool) -> None:
    calm = _EASES.sub(" ", text)
    feeling = said(_FEELING, calm)
    if not feeling or not _BODY.search(calm) or not _SENSES.search(calm) or (_WRITTEN.search(calm) and not _REAL_BODY.search(calm)):
        return
    note.add("1(c)", feeling)
    if "1(c)" not in note.facts["annex_iii_points"]:
        return
    note.flag("emotion_recognition", feeling)
    at_work = _AT_WORK.search(_OTHER_APPLICANT.sub(" ", calm))
    if (at_work or _AT_SCHOOL.search(calm)) and not _OTHERS.search(calm) and not medical_or_safety and not practise:
        note.ban("emotion_workplace_or_school", feeling)


def _work(note: _Notes, text: str, informs: bool) -> None:
    if (invited := said(_WHO_IS_INVITED, text)) and not _NOT_A_JOB.search(text) and not _OTHER_INTERVIEW.search(text) and not informs:
        note.add("4(a)", invited)
    applications = said(_APPLICATIONS, text)
    cv = said(_CV, text)
    if (cv or (applications and _JOB.search(text))) and said(_DECIDES, text) and not _NOT_A_JOB.search(text) and not informs:
        note.add("4(a)", cv or applications)
    if promoted := said(_PROMOTED, text):
        if said(_DECIDES, text) or _AI_NAMED.search(text):
            note.add("4(b)", promoted)
    if per_person := said(_PER_PERSON, text):
        if _PAY_ROUND.search(text):
            note.add("4(b)", per_person)
    if record := said(_PAST_RECORD, text) or said(_HOW_FAST, text):
        if _HANDS_OUT.search(text):
            note.add("4(b)", record)
    if (best := said(_THE_BEST_ONE, text)) and _HANDS_OUT.search(text):
        note.add("4(b)", best)
    if (watched := said(_WORK_SCORE, text)) and (_STAFF.search(text) or (_TEAM.search(text) and "productiv" in watched.group())) and not _NOBODY_NAMED.search(text):
        note.add("4(b)", watched)
    if tired := said(_WEARS_DOWN, text):
        if _STAFF.search(text) and _LOOKS_FOR.search(text) and not _NOBODY_NAMED.search(text):
            note.add("4(b)", tired)


def _society(note: _Notes, text: str) -> None:
    life = [words for words in (said(rule, text) for rule in _LIFE_FACTS) if words]
    civic = said(_CIVIC_SCORE, text)
    if _SOMEBODY.search(text) and _SUFFERS.search(text) and ((civic and life) or (len(life) >= 2 and said(_SCORE, text))):
        note.ban("social_scoring", civic or said(_SCORE, text))

    if not _PROTECTS.search(text):
        weak, sells, pushes = said(_WEAK, text) or said(_WEAK_MOMENT, text), _SELLS.search(text), said(_PUSHES, text) or (said(_OFFERS_MORE, text) if _DESPERATE.search(text) else None)
        if weak and sells and (pushes and (_WEAK_MOMENT.search(text) or _AI_NAMED.search(text) or _AI.search(text))):
            note.ban("exploitation_of_vulnerability", weak)
        out_of, untrue = said(_TALKS_OUT, text), _UNTRUE.search(text)
        if out_of and untrue:
            note.ban("manipulation_or_deception", out_of)

    crime = said(_CRIME, text)
    if crime and said(_WILL_OFFEND, text) and _ON_PROFILE_ALONE.search(text) and _POINTS_AT_PEOPLE.search(text) and not _VICTIM.search(text) and not _HAS_A_RECORD.search(text):
        note.ban("predictive_crime_risk", crime)
    victim = said(_VICTIM, text)
    if victim and _RISK.search(text) and _POLICE.search(text):
        note.add("6(a)", victim)


def _school(note: _Notes, text: str, informs: bool) -> None:
    place = said(_STUDY_PLACE, text)
    if place and _ASKING_FOR_A_PLACE.search(text) and said(_DECIDES, text) and not _JOB.search(text) and not informs:
        note.add("3(a)", place)
    grades = said(_GRADES, text)
    if grades and _PUPIL_WORK.search(text) and not _TEACHER_MARKS.search(text) and not (place and _GRADES_ARE_INPUT.search(text)):
        note.add("3(b)", grades)
    cheats = said(_CHEATS, text)
    if cheats and _EXAMS.search(text) and (_SENSES.search(text) or _BODY.search(text)):
        note.add("3(d)", cheats)


def _services(note: _Notes, text: str, informs: bool) -> None:
    benefit = said(_BENEFIT, text)
    if benefit and said(_DECIDES, text) and not informs:
        note.add("5(a)", benefit)
        if not _LENDS.search(text):
            note.drop("5(b)")  # "repay the allowance" is no loan
    cover = said(_LIFE_COVER, text)
    if cover and said(_PRICES, text) and not informs:
        note.add("5(c)", cover)
    asylum = said(_ASYLUM, text)
    if asylum and _CREDIBLE.search(text) and not informs:
        note.add("7(c)", asylum)
    loans = said(_LENDS_ELSEWHERE, text)
    if loans and _TURNS_DOWN.search(text) and _AI.search(text) and not _FIRMS.search(text) and not informs:
        note.add("5(b)", loans)
    emergency = said(_EMERGENCY, text)
    if emergency and said(_FIRST, text) and (said(_DECIDES, text) or _AI.search(text)) and not informs and not _ADMINISTRATIVE.search(text):
        note.add("5(d)", emergency)


def _talks_and_makes(note: _Notes, text: str) -> None:
    if not _BOT_IS_INTERNAL.search(text):
        note.flag("direct_human_interaction", said(_BOT, text) or (said(_SOME_BOT, text) if _IN_TALK.search(text) else None) or said(_IT_ANSWERS, text) or (said(_ANSWERS_PEOPLE, text) if _AI.search(text) or _TOY.search(text) else None))
    media = None if _FINDS_FAKES.search(text) else said(_MEDIA_TOOL, text) or said(_MADE_MEDIA, text) or said(_WRITES_FOR_USERS, text)
    note.flag("generates_synthetic_content", media)
    if media and re.search(r"\b(?:videos?|voices?|avatars?|lips?|stimme|voix|voz|veu|voce)\b", text):
        note.flag("public_interest_text", said(_REAL_PERSON, text))  # the app's "public_deepfake" option maps to this fact
    if _UNREVIEWED.search(text) and (_AI_NAMED.search(text) or _THE_TOOL_WRITES.search(text)):
        note.flag("public_interest_text", said(_WRITES_NEWS, text))


def apply_ticket_rules(text: str, facts: dict[str, Any], *, medical_or_safety: bool, practise: bool) -> dict[str, list[str]]:
    """Adjust the facts read so far, in place, after apply_everyday_rules. Returns the words behind each new reading."""
    note = _Notes(facts)
    if _SCREEN_BUG.search(text) and not _AI_NAMED.search(text):
        for point in list(facts["annex_iii_points"]):
            note.drop(point)
        facts["ruled_out"] = sorted(note.ruled_out)
        return note.reasons
    for part in _parts(text):
        informs = bool(_BOT.search(part) or _SOME_BOT.search(part) or _ANSWERS_PEOPLE.search(part)) and bool(_ONLY_INFORMS.search(part)) and not re.search(r"\b(?:decid|rank|scor|reject|approv|assess|evaluat|select)\w*\b", part)
        if informs:
            for point in ("3(a)", "4(a)", "5(a)", "7(c)"):
                if point in facts["annex_iii_points"]:
                    note.drop(point)
        _feelings(note, part, medical_or_safety, practise)
        who = said(_KNOWS_WHO, part)
        if who and re.match(r"spot|tell", who.group()) and (_FEELING.search(part) or _SEES_THAT_SOMEBODY_IS_THERE.search(part)):
            who = None
        if who and _CAMERA_OR_FACE.search(part) and not _OWN_ACCESS.search(part) and not _NOT_WHO_IT_IS.search(part):
            note.add("1(a)", who)
        _work(note, part, informs)
        _society(note, part)
        _school(note, part, informs)
        _services(note, part, informs)
        _talks_and_makes(note, part)
        if road := said(_ROAD_CONTROL, part) or said(_ROAD_CLOSED, part):
            note.add("2", road)
        if (guard := said(_STOPS_THE_MACHINE, part)) and _AI.search(part) and _MACHINE.search(part):
            note.flag("annex_i_product", guard)
        if (assist := said(_VEHICLE_SAFETY, part)) and _VEHICLE.search(part):
            note.flag("annex_i_product", assist)
        model = said(_LANGUAGE_MODEL, part)
        if model and _RELEASES.search(part) and _FROM_SCRATCH.search(part):
            note.flag("provides_gpai_model", model)
    if practise and "4(a)" in facts["annex_iii_points"] and not said(_DECIDES, text):
        note.drop("4(a)")
    if not facts["annex_iii_points"] and not facts["possible_prohibited_practices"] and len(re.findall(r"\w+", text)) <= 30:
        camera, insights, score = said(_SMART_CAMERA, text), said(_PEOPLE_INSIGHTS, text), said(_CUSTOMER_SCORE, text)
        ask = [*(["1(a)"] if camera and not _CAMERA_PURPOSE.search(text) and not _SEES_THAT_SOMEBODY_IS_THERE.search(text) else []), *(["4(b)"] if insights else []),
               *(["5(b)"] if score and not _CUSTOMER_SCORE_KIND.search(text) else [])]
        if ask:
            facts["area_to_confirm"] = sorted({*facts.get("area_to_confirm", []), *ask})
    facts["ruled_out"] = sorted(note.ruled_out)
    return note.reasons
