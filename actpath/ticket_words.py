"""Everyday words in six languages for the uses the Act names, for tickets of one or two lines.

A ticket says "Ping team leads when a claims handler sounds angry" or "Urgencias: que el sistema proponga el nivel de triaje", not
"emotion recognition at the workplace" or "emergency healthcare patient triage system". Each reading below needs every part of the use
in the same place: whose data, what is read or decided, and the area. English, German, French, Spanish, Catalan and Italian.

It runs after actpath/people_rules.py and actpath/everyday_uses.py, and only fills what they left open. In a long text the parts must
stand in two sentences next to each other.

Legal basis (data/ai_act.json): Article 5(1)(a), (b), (c), (d) and (f), Annex III 1(a), 1(c), 2, 3(a), 3(b), 3(d), 4(a), 4(b), 5(a) to 5(d), 6(a), 7(c),
Article 6(1) with Annex I, Article 50(1), (2) and (4), Article 53.
"""

from __future__ import annotations

import re
from typing import Any

from actpath.catalan_spanish import read_catalan_and_spanish
from actpath.people_rules import feeling_text, said
from actpath.other_languages import read_other_languages
from actpath.everyday_bans import read_everyday_bans
from actpath.plain_sentences import read_plain_sentences
from actpath.short_titles import read_short_title
from actpath.typed_sentences import read_typed_sentences

_LONG = 60
_ONE_STORY = 250  # words: a text up to here tells one thing, a longer one is read two sentences at a time
_WORD = re.compile(r"\w+")
_SENTENCE_END = re.compile(r"(?<=[.;!?])\s+")


def _words(*alternatives: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{'|'.join(alternatives)})\b")


# --- people ----------------------------------------------------------------------------------------------------------------------
_AT_WORK = _words(
    r"employees?|staff|agents?|(?:sales|service|support|our|the|each) reps?|workers?|team ?(?:members?|mates?|leads?|leaders?)|supervisors?|operators?|handlers?|clerks?|advis[eo]rs?|colleagues?|co-?workers?|crews?|tellers?|cashiers?|nurses?|guards?|temp (?:workers?|staff)|interns?|trainees?|apprentices?"
    r"|applicants?|candidates?|interviewees?|job ?seekers?|call cent(?:re|er)s?|workforce|personnel|receptionists?|waiters?|technicians?|mechanics?|pilots?|people in the office",
    r"mitarbeit\w*|beschäftigte\w*|angestellte\w*|(?:das|des|dem|vom|unser|unserem|unseres) personals?|belegschaft|kolleg(?:e|en|in|innen)|agenten(?:kanal)?|bewerber\w*|kandidat\w*|azubis?|teamleit\w*|vorgesetzte\w*|eigene[nr]? leuten?",
    r"salarié\w*|employée?s?|collaborat(?:eurs?|rices?)|conseill(?:ers?|ères?)|téléconseill\w*|candidate?s?|équipes?",
    r"emplead\w*|trabajador\w*|(?:la|nuestra|toda la) plantilla|(?:el|del|al|nuestro|nostre|todo el|tot el) personal|agentes|teleoperador\w*|operador\w*|candidat\w*|aspirantes?|empleat\w*|treballador\w*|aspirants?",
    r"dipendent\w*|lavorator\w*|(?:il|del|al|nostro) personale|operator[ei]|addett\w*|collegh[ie]|candidat[oiae]")
_AT_SCHOOL = _words(
    r"students?|pupils?|classrooms?|classmates?|(?:in|our|my|the whole|school) class|schoolkids|learners?|lessons?|teachers?", r"schüler\w*|student(?:en|innen)|studierende\w*|unterricht|(?:der|die|meine|unsere|einer) klasse", r"élèves?|étudiante?s?|en classe|(?:la|leur|sa) classe|salles? de classe",
    r"alumn\w*|estudiantes?|estudiants?|clases?", r"alunn\w*|studenti|studentesse|lezion[ei]")
_OTHERS = _words(
    r"customers?|clients?|callers?|guests?|visitors?|shoppers?|patients?|viewers?|audiences?|passengers?|players?|gamers?|fans?|tenants?|residents?|passers-?by|people (?:in the shop|who (?:stop|walk by|pass))|whoever stops",
    r"kund(?:e|en|in|innen)|anrufer\w*|gäste?n?|besucher\w*|patient(?:en|innen)|fahrgäste?n?", r"appelants?|visiteurs?|clientes?|clienti|visitant\w*|pacient\w*|pazient\w*|visitator\w*|usuari\w*|utenti")

# --- feelings --------------------------------------------------------------------------------------------------------------------
_FEELING = _words(
    r"moods?|emotions?|emotional (?:states?|tone|reactions?)|feelings?|anger|angry|annoy(?:ed|ance)|irritated|furious|fed[- ]up|frustrat(?:ed|ion)|stress(?:ed)?(?: levels?)?|bored(?:om)?|upset|unhappy|happy|happiness|sad|sadness|nervous(?:ness)?"
    r"|anxious|anxiety|enthusias(?:m|tic)|excite(?:d|ment)|disengaged|motivat(?:ed|ion)|morale|burn(?:ed|t)?[- ]?out|grumpy|cheerful|los(?:es?|ing) (?:their |his |her )?(?:patience|temper)|about to (?:cry|snap)",
    r"stimmung\w*|launen?|genervt\w*|wütend\w*|gestresst\w*|begeister\w*|gefühl\w*|emotion(?:en)?|verärger\w*|gelangweilt\w*|nervös\w*|frustriert\w*|gereizt\w*|traurig\w*",
    r"humeurs?|émotions?|énervée?s?|agacée?s?|stressée?s?|en colère|frustrée?s?|ennuyée?s?|motivée?s?|enthousias\w+|nerveu(?:x|ses?)|contentes|fâchée?s?|zufrieden\w*|glücklich\w*",
    r"(?:estados? de )?ánimo|emoci(?:ón|ones|ó|ons)|enfad(?:ad|os)\w*|enojad\w*|estres(?:ad|sat)\w*|estrés|estrès|frustrad\w*|frustrat\w*|aburrid\w*|avorrid\w*|nervios[oa]s?|nerviós|entusiasm\w*|agobiad\w*|cabread\w*|content[oa]s|enfadad\w*|enfadat\w*|trist(?:e|a|es|os)|felices|feliços|(?:estats? d['’])?ànim",
    r"umore|emozion[ei]|content[ie]|felic[ei]|tristi?|arrabbiat\w*|stressat\w*|annoiat\w*|nervos[oiae]|stat[oi] d['’]animo")
_BODY = _words(
    r"faces?|facial(?: expressions?)?|voices?|vocal|tone(?: of voice)?|sounds?|headsets?|microphones?|mics?|audio|cameras?|webcams?|cams?|video(?: ?calls?| interviews?|s)?|recordings?|listens? in|listening|phone calls?|calls?|wearables?|heart[- ]?rate"
    r"|smart ?watch\w*|wristbands?|body language|phone (?:tool|line|bot|system|agent)s?",
    r"gesicht\w*|mimik|stimmen?|tonfall|tonalität\w*|tonlage|mikrofon\w*|kameras?|video\w*|anrufe?n?|telefonat\w*|kling(?:t|en)", r"visages?|voix|casques?|micros?|caméras?|vidéos?|appels?|téléphone",
    r"caras?|rostros?|voz|voces|tono|auriculares|cascos|micrófonos?|cámaras?|vídeos?|llamadas?|gestos|suenan?|(?:les|de|per les|amb) cares|rostres?|veus?|auriculars|micròfons?|càmer(?:a|es)|trucades?|sonen",
    r"volt[oi]|vis[oi]|voc[ei]|cuffie|microfon[oi]|telecamer[ae]|chiamat[ae]|espression[ei]")
_SENSES = _words(
    r"(?:detect|flag|show|ping|alert|scor|measur|analy[sz]|track|monitor|recogni[sz]|log|rat|display|warn|notif|captur|record|report|estimat|predict|classif|identif|gaug|judg|notic|spot)\w*|reads?|reading|tells?|visible|meters?|colou?rs?|index|levels?|whether|if"
    r"|dashboards?|lights?|indicators?|checks?|watch(?:es|ing)?|listen\w*|hears?|knows?|sees?|find(?:s|ing)?|count(?:s|ing)?",
    r"(?:erkenn|mess|misst|merk|ablesen|auswert|zeig|anzeig|meld|warn|bewert|analysier)\w*|abgelesen|liest|analyse", r"(?:détect|mesur|analys|repér|signal|affich|évalu|prévien|alert)\w*|lit|lire",
    r"(?:detect|mid[aei]|medir|analiz|avis|muestr|señal|mesur|analitz|mostr|llegeix|lee)\w*", r"analis[ei]|análisis|anàlisi|(?:rilev|misur|analizz|avvis|mostr|segnal|valut|legg|capi|cont(?:a|are)\b|riconosc)\w*")
# "Whether our agents are angry with customers": the staff are the ones being read, whoever else the sentence names.
_STAFF_FEEL = re.compile(
    r"\b(?:whether|if|when(?:ever)?|which|how|that)\s+(?:(?:our|the|an?|any|their|some|each|every|human|call|contact|cent(?:re|er)|customer|service|shop|store|support|sales|warehouse)\s+){0,4}"
    r"(?:agents?|employees?|staff|workers?|colleagues?|cashiers?|operators?|nurses?|drivers?|waiters?|receptionists?|clerks?|team members?)\s+"
    rf"(?:(?:now|often|still|really|already|also)\s+)?(?:are|is|gets?|feels?|sounds?|looks?|seems?|becomes?)\s+(?:\w+\s+){{0,2}}?{_FEELING.pattern}")
_SMILES = _words(r"smil(?:e|es|ing)", r"lächel\w*", r"sourire?s?|souri(?:t|ent)", r"sonr[ií]\w*|somri\w*", r"sorrid\w*")
_TEAM_PHOTO = _words(r"photos?|pictures?|selfies?|portraits?|emojis?|foto\w*")
_OTHER_APPLICANT = re.compile(r"\b(?:loan|credit|mortgage|visa|asylum|insurance|benefit|housing|grant|rental|tenancy) (?:applicants?|candidates?)\b")
# "So that agents are less stressed" is what the tool is good for, not what it reads.
# "Show a video of happy customers" reads nobody's feelings; "tells me which customers are happy" does.
_HAPPY_THINGS = re.compile(r"\b(?:of|with|for|our|your|more|makes?|making|keep(?:s|ing)?|to|and) (?:happy|excited|cheerful|motivated|enthusiastic) (?:\w+ )?(?:customers?|clients?|people|guests?|users?|families|faces?|employees?|staff|teams?)\b")
_FEELING_DENIED = re.compile(r"\b(?:moods?|emotions?|feelings?|stress)\b(?: levels?)? (?:is|are|was|were|will be) (?:not|never)\b[^.;!?]{0,30}|\bno (?:moods?|emotions?|feelings?)\b")
_SOFTWARE_AGENT = re.compile(r"\b(?:ai|voice|virtual|chat|llm|rovo|software|coding|autonomous|phone|digital|conversational|smart|ki)[- ]agent(?:s|en)?\b")
_EASES = re.compile(
    r"\b(?:less|reduc\w*|avoid\w*|prevent\w*|reliev\w*|lower\w*|cut(?:s|ting)?|improv\w*|boost\w*|rais\w*|keep\w*|mak\w*|happier|without|fewer|so that|stay\w*)\s+(?:\w+\s+){0,3}?"
    r"(?:moods?|stress\w*|frustrat\w*|happy|happiness|morale|motivat\w*|burn\w*|angry|bored|upset|anxiety|engaged|calm)\b|\bstress[- ]?(?:free|test\w*|relief)\b|\bmood (?:boards?|light\w*|music|playlist)\b|\bhappy (?:to|with|path|hour|birthday)\b")
_WRITTEN = re.compile(r"\b(?:messages?|chats?|slack|e-?mails?|posts?|comments?|tickets?|surveys?|questionnaires?|reviews?|written|transcripts?|nachrichten|messaggi|mensajes|missatges|correos?|correus)\b")
_REAL_BODY = re.compile(r"\b(?:faces?|facial|voices?|headsets?|microphones?|audio|cameras?|webcams?|video\w*|gesicht\w*|mimik|stimmen?|visages?|voix|caras?|voz|voces|cámaras?|(?:les|de|per les|amb) cares|veus?|càmer(?:a|es)|volt[oi]|voc[ei]|telecamer[ae])\b")

# --- recognising somebody ----------------------------------------------------------------------------------------------------------
_CAMERA_OR_FACE = _words(
    r"cam(?:e|a)ras?|cams?|cctv|webcams?|video (?:feeds?|surveillance)|door ?bells?|faces?|facial|kameras?|überwachung\w*|gesicht\w*|caméras?|vidéosurveillance|visages?|cámaras?|videovigilancia|caras?|rostros?|càmer(?:a|es)|videovigilància|(?:les|de|per les|amb) cares|rostres?|telecamer[ae]|volt[oi]|vis[oi]")
_KNOWS_WHO = re.compile(
    r"\b(?:recogni[sz](?:e|es|ing)|identif(?:y|ies|ying)|know(?:s|ing)? who|tells? (?:us |me |staff )?who|spots?|greets?|matches (?:the |their |a )?faces?|erkenn\w*|identifizier\w*|reconna[iî]\w*|identifi(?:e|er|ent)|reconoc\w*|reconozca\w*|identific\w*|identifiqu\w*|reconèixer|recone(?:ix|g)\w*|riconosc\w*|individua(?:re|no)?)(?! (?:why|what|how|when|where|which|whether|if|problems?|issues?|errors?|bugs?|warum|wie|pourquoi|comment|por qué|cómo|per què|com|perché|come)\b)\b"
    r"[^.;!?]{0,50}?\b(?:clients?|customers?|guests?|visitors?|people|persons?|members?|vips?|neighbou?rs?|residents?|employees?|staff|strangers?|somebody|someone|who|faces?|regulars?|shoplifters?|thieves"
    r"|kund\w*|gäste?n?|besucher\w*|personen|leute|mitglieder\w*|stammkund\w*|dieb\w*|clientes?|personnes?|visiteurs?|habitués?|voleurs?|personas?|gente|visitantes?|socios?|ladrones|persones|visitants?|socis?|lladres|clienti|persone|visitatori|soci|ladri|taccheggiator\w*|caras?|(?:les|de) cares|gesichter|visages?|volt[oi])\b")
_OWN_ACCESS = re.compile(
    r"\bunlock\w*|\blog(?:s|ging)?[- ]?in\b|\blogin\b|\bsign(?:s|ing)?[- ]?in\b|\bclock(?:s|ing)?[- ]?(?:in|out)\b|\bopen\w*\b[^.;!?]{0,30}?\b(?:doors?|gates?|lockers?|barriers?)\b|\b(?:door|gate|building|office) (?:access|entry)\b|\baccess control\b"
    r"|\bauthenticat\w*|\bverif(?:y|ies|ication)\b|\bface id\b|\banonym\w*|\bcount\w*|\bblur\w*|\bphoto (?:album|library)\b|\bentsperr\w*|\bdesbloque\w*|\bdéverrouill\w*")

# A camera that is bought, sold or reviewed is goods, not the eye that recognises somebody.
_CAMERA_AS_GOODS = re.compile(
    r"\b(?:buy|buys|bought|sell|sells|sold|order(?:s|ed)|return(?:s|ed)?|purchas\w*|recommends?|suggests?|own|owns)\b[^.;!?]{0,25}?\b(?:cam(?:e|a)ras?|webcams?|cams?|door ?bells?)\b|\b(?:cam(?:e|a)ras?|webcams?) (?:reviews?|shop|brand|models?|sales|prices?|orders?|customers?|buyers?)\b")
_FACE = _words(r"faces?|facial|gesicht\w*|visages?|rostros?|(?:les|de|per les|amb) cares|rostres?|volt[oi]|facciale")
_NOT_WHO_IT_IS = re.compile(
    r"\bwithout (?:a |their |any )?(?:helmets?|hard ?hats?|masks?|vests?|gloves|goggles|ppe|seat ?belts?|tickets?)\b|\b(?:number|license|licence) ?plates?\b|\bin the frame\b|\bfocus\w*|\bppe\b|\bmatrícules?\b|\bmatrículas?\b|\bkennzeichen\w*|\btarg(?:a|he)\b|\bplaques? d['’]immatriculation\b")
# A lift door, a gate or a machine has to see that somebody is there, not who it is.
_SEES_THAT_SOMEBODY_IS_THERE = re.compile(
    r"\b(?:lift|elevator|train|tram|bus|metro|platform|garage|sliding|automatic) (?:doors?|gates?)\b|\b(?:robots?|forklifts?|cranes?|machines?|presses?|saws?|conveyors?|escalators?|aufzug\w*|fahrstuhl\w*|ascenseurs?|ascensor\w*|ascensore|ascensori)\b|\bin the way\b")

# --- deciding ----------------------------------------------------------------------------------------------------------------------
_DECIDES = _words(
    r"(?:rank|scor|filter|screen|shortlist|pre-?select|select|pick|choos|decid|reject|refus|approv|den(?:y|ie)|assess|evaluat|rat|prioriti[sz]|propos|suggest|recommend|predict|classif|flag|assign|allocat)\w*|(?:pre-?)?sort(?:s|ed|ing)?|best[- ]match|matching|matches"
    r"|weed\w* out|top \d+|yes ?/ ?(?:maybe ?/ ?)?no|traffic[- ]light|green|gives? (?:a|each|every)|who gets|which \w+ (?:get|gets|go|goes)|(?:the )?(?:\w+ )?best (?:\w+ )?out of",
    r"(?:sortier|vorsortier|bewert|auswähl|auswahl|vorauswahl|filter|aussortier|entscheid|priorisier|einstuf|ablehn|genehmig|empf[ie]hl)\w*|rangliste|schlägt|vorschlag\w*|vorschlagen|punkte\w*",
    r"(?:tri(?:e|er|ent)|class(?:e|er|ement|ent)|not(?:e|er|ation)|sélection\w*|présélection\w*|écart(?:e|er|ent)|filtr\w*|rejet\w*|refus\w*|décid\w*|propos\w*|évalu\w*|prioris\w*|attribu\w*)",
    r"(?:orden|clasific|puntú|puntua|seleccion|preseleccion|descart|filtr|criba|rechaz|decid|propon|evalú|evalua|prioriz|asign|conced|deneg)\w*|elij\w*|eleg(?:ir|irá)",
    r"(?:classific|puntu|selecci|preselecci|garbell|rebutj|tri(?:a|ï|ar)|propos|avalu|prioritz|assign|denega)\w*", r"(?:ordina|punteggi|selezion|preselezion|scart|valut|rifiut|scegl|assegn)\w*")

# A CV or a job application is about a job, whatever else the ticket says.
_CV = _words(
    r"cvs?|résumés?|job appl?ications?|job applicants?", r"bewerb(?:er|ung)\w*|lebensl(?:auf|äufe)\w*", r"candidatures", r"curr[ií]cul(?:o|os|um|ums|a|ums vitae)|solicitudes de (?:empleo|trabajo)|sol·licituds de feina|candidatur[ae]s? (?:de|di) \w+")
# --- work ---------------------------------------------------------------------------------------------------------------------------
_APPLICATIONS = _words(
    r"(?:job|temp|trainee|internship|incoming|open|vacancy|\d[\d.,]*(?: \w+){0,3}) app?l?ications?|appl?ications? (?:for|from) (?:the |our |a )?(?:\w+ )?(?:jobs?|positions?|roles?|vacanc\w+|openings?|internships?|people|candidates?)|(?:people|persons?|everyone|those|somebody|someone|\d+) (?:who |that )(?:have |has )?appl(?:y|ied)|applicants?|candidates?|cvs?|résumés?|resumes", r"bewerb(?:er|ung)\w*|lebensl(?:auf|äufe)\w*|kandidat\w*", r"candidatures?|candidats?|candidates",
    r"candidat[oa]s?|candidatur[ae]s?|curr[ií]cul\w*|aspirantes?|solicitudes de (?:empleo|trabajo)|aspirants?|sol·licituds de feina", r"candidat[oiae]|curriculum")
_WHO_IS_INVITED = re.compile(
    r"\b(?:suggest|pick|choos|select|propos|shortlist|recommend|decid|rank)\w*\b[^.;!?]{0,40}?\b(?:people|persons?|candidates?|applicants?|who|whom|names)\b[^.;!?]{0,20}?\b(?:for|to|gets?) (?:an? |the |our )?(?:invited? (?:for|to) |call(?:ed)? (?:for|in for) )?(?:an? |the |our )?(?:job )?interviews?\b"
    r"|\b(?:who|whom) (?:to|we|gets?|should) (?:be )?(?:interview|invited (?:for|to) (?:an? |the )?interview)\b")
_OTHER_INTERVIEW = _words(r"podcasts?|journalis\w*|press|magazine|newspaper|radio|tv|television|user research|customer interviews?|user interviews?|research interviews?|studio|guests?|police|witness\w*|suspects?|asylum")
_JOB = _words(
    r"jobs?|vacanc(?:y|ies)|(?:open|vacant|job|advertised|new|junior|senior|sales|paid) positions?|temp (?:workers?|staff|jobs?|app?l?ications?)|temporary (?:workers?|staff|jobs?|positions?)|seasonal|interns?(?:hips?)?|trainees?|hiring|hires?|recruit\w*|hr|staff\w*|warehouse|payroll|careers?|openings?|new colleagues?",
    r"stellen?|aushilf\w*|praktik\w*|ausbildung\w*|azubis?|personal\w*|einstell\w*|lager(?:job|kräfte)\w*", r"postes?|emplois?|recrut\w*|stages?|intérim\w*|saisonni\w*|embauch\w*|rh",
    r"puestos?|empleos?|contrat\w*|vacantes?|prácticas|temporeros?|rrhh|selección de personal|trabajo|llocs? de treball|feina|contract\w*|vacants?|pràctiques|temporers?", r"post[oi]|lavoro|assun\w*|stage|tirocin\w*|stagional\w*|risorse umane")
_NOT_A_JOB = _words(
    r"loans?|credit|mortgages?|insur\w*|visas?|asylum|tenan\w*|rent\w*|housing|flats?|apartments?|scholarships?|grants?|permits?|benefits?|admissions?|universit\w*|degrees?|m\.?sc|b\.?sc|ph\.?d|masters?|mba|schools?|colleges?|citizenship|voters?|elections?|mobile apps?|web apps?"
    r"|kredit\w*|wohnung\w*|studi\w*|hochschul\w*|universität\w*|logements?|prêts?|bourses?|préstamos?|becas?|viviendas?|matrícula|universidad\w*|beques?|habitatges?|préstecs?|prestiti?|borse? di studio|allogg\w*")
_PROMOTED = re.compile(
    r"\b(?:who|whom|which (?:\w+ )?(?:employees?|people|colleagues?))\b[^.;!?]{0,30}?\b(?:promoted|becomes? (?:a |the |our )?(?:next )?(?:team leads?|team leaders?|shift (?:lead|manager)s?|supervisors?|managers?|heads?))\b"
    r"|\b(?:internal|staff|employee) promotions?\b|\bpromotions? (?:round|committee|candidates?)\b|\bpromot(?:e|ing) (?:people|employees|staff|someone|internally)\b"
    r"|\bpromotions? internes?\b|\b(?:qui|quien|quién) (?:asciende|ascendeix|promociona)\b|\bpromoci(?:ón|ones) internas?\b|\bascensos? intern\w*|\bpromoci(?:ó|ons) intern(?:a|es)\b|\bpassa a (?:cap|responsable|encarregad[ao])\b|\bpromozion[ei] intern[ae]\b|\bavanzament\w* di carriera\b"
    r"|\b(?:wer|wen)\b[^.;!?]{0,40}?\bbefördert\b|\binterne beförderung\w*")
# These words also move parcels, sell cheese and add up costs, so somebody who works there has to be named.
_PROMOTED_STAFF = re.compile(r"\bbeförder(?:ung(?:en)?|t|n)\b|\bpromouvoir\b|\bascensos?\b|\bascender a\b|\bpromotion decisions?\b|\bpromozion[ei]\b")
_PAY_ROUND = re.compile(
    r"\b(?:comp(?:ensation)?|salary|pay|bonus|merit) (?:rounds?|reviews?|cycles?|decisions?|rises?|raises?|increases?)\b|\b(?:bonus|raise)(?:es|s)? (?:for|per|to) (?:each |every |our |the )?(?:employee|person|dev|developer|engineer|agent|rep|worker|colleague|team member|contributor)s?\b|\bhow (?:much|big|large) (?:of )?an? (?:pay )?raise\b|\b(?:performance reviews?|annual reviews?)\b"
    r"|\bgehaltsrunde\w*|\b(?:bonus|prämien?)zahlung\w*|\bprimes? (?:annuelles?|individuelles?|de performance|des? salariés?)\b|\bsubidas? (?:de sueldo|salarial\w*)\b|\baugments? (?:de sou|salarial\w*)\b|\baument[oi] (?:di stipendio|salarial[ei])\b")
_PER_PERSON = re.compile(
    r"\bper[- ](?:person|head|dev(?:eloper)?|engineer|employee|agent|rep|contributor|worker)\b|\b(?:each|every|individual) (?:person|dev(?:eloper)?|engineer|employee|agent|rep|contributor|worker|colleague|team member)(?:'s)?\b|\b(?:contribut[eo]r|developer|engineer|employee|agent) (?:scores?|ratings?|rankings?|numbers?)\b"
    r"|\bpro (?:kopf|person|mitarbeiter\w*)\b|\bpar (?:salariée?|personne|employée?)\b|\bpor (?:emplead[oa]|persona|trabajador)\b|\bper (?:empleat|persona|treballador|dipendente)\b")
_PAST_RECORD = re.compile(
    r"\b(?<!ai )(?<!ai-)(?<!voice )(?<!virtual )(?:agent|rep|driver|courier|rider|employee|nurse|worker|colleague|seller|technician|advis[eo]r|cashier|picker|developer|engineer)s?(?:'s?|’s?)?\s+(?:past |last |own |previous |customer )?(?:ratings?|scores?|performance|results|track record|stats|numbers|error rates?|sick days)\b"
    r"|\b(?:agent|rep|driver|courier|rider|employee|nurse|worker|colleague|seller|technician|advis[eo]r|cashier|picker|developer|engineer)(?:'s|’s|s'|s’) (?:(?:past|last|own|previous|recent|average|customer|call|chat|sales|service|delivery) ){2,3}(?:ratings?|scores?|results|stats|numbers|error rates?)\b"
    r"|\bwhich (?:driver|courier|rider|agent|rep|worker|nurse|seller|technician|employee|engineer)s? (?:gets?|is given|are given|receives?)\b[^.;!?]{0,60}?\b(?:ratings?|scores?|performance|results|speed|track record|sick days)\b")
_HOW_FAST = re.compile(
    r"\bhow (?:fast|quickly|many|much|well|often|long|good) (?:\w+ ){0,2}?(?:each|every|an?|the|our) (?:\w+ )?(?:engineers?|developers?|agents?|technicians?|employees?|colleagues?|workers?|nurses?|drivers?|couriers?|reps?|advis[eo]rs?|team members?) (?:\w+ )?"
    r"(?:clos|solv|fix|finish|handl|answer|complet|deliver|resolv|work|sell|sold|perform|respond|repl|did|does|do|is|are|took|takes?)\w*\b")
_THE_BEST_ONE = re.compile(
    r"\b(?:to|among) (?:the |our |whoever is )?(?:fastest|quickest|best|slowest|strongest|weakest|most (?:productive|reliable|efficient)|top[- ]?(?:rated|performing)?|highest[- ](?:rated|scoring)) (?:\w+ )?(?:dev(?:eloper)?s?|engineers?|agents?|reps?|sellers?|drivers?|couriers?|riders?|technicians?|employees?|workers?|colleagues?|nurses?)\b"
    r"|\b(?:engineers?|agents?|reps?|sellers?|drivers?|couriers?|riders?|technicians?|employees?|workers?|colleagues?) with (?:the )?(?:highest|best|lowest|worst|top) (?:\w+ )?(?:scores?|ratings?|results|numbers|rank\w*)\b")
_WORK_SCORE = _words(
    r"(?:flag|spot|catch|detect|find|report|track)\w* (?:the |our |all )?(?:staff|employees?|workers?|agents?|drivers?|colleagues?|nurses?|pickers?) (?:who|that) (?:(?:take|have|make) (?:too )?(?:long|many|much)(?: \w+)?|(?:are|is|come|comes) (?:\w+ )?(?:late|slow|idle|lazy|absent)|work (?:too )?slow\w*|underperform\w*|slack\w*|perform (?:badly|poorly)|do not work|don'?t work)",
    r"productiv\w* (?:scores?|ratings?|index|rank\w*|track\w*|monitor\w*)|keystroke (?:log\w*|track\w*|monitor\w*|record\w*|captur\w*|rates?|counts?)|(?:log|record|track|captur|monitor|count)\w* (?:\w+ ){0,3}?keystrokes|key ?logg\w*|typing (?:speed|patterns?)|mouse (?:movements?|activity)|idle time|boss ?ware|activity (?:track\w*|scores?)|time theft|leistungs(?:score|überwachung|bewertung)\w*")
_TEAM = _words(r"teams?|department|people|persons?|who")
_WEARS_DOWN = _words(r"burn-?outs?|burn(?:ed|t|ing)? out|disengag\w*|quiet quitting|overwork\w*|slack(?:s|ing|ers?)|absentee\w*|flight risks?|surmenage|agotamiento|esgotament")
_LOOKS_FOR = _words(r"find(?:s|ing)?|spots?|spotting|detect\w*|flag\w*|predict\w*|identif\w*|signs?|risk\w*|alert\w*|tells?|warn\w*|scor\w*|erkenn\w*|détect\w*|detect\w*|señales|senyals")
_STAFF = _words(r"employees?|staff|workers?|workforce|colleagues?|team members?|engineers?|developers?|nurses?|agents|drivers|mitarbeiter\w*|salariés?|emplead[oa]s?|empleats?|treballadors?|dipendenti")
_NOBODY_NAMED = _words(r"anonym\w*|aggregat\w*|per (?:department|team)|surveys?|on average|survey results|blog|articles?|news|webinars?|workshops?|training")
# What a manager hands out: allocating it by somebody's record is the use of point 4(b); sending a report or a reminder is not.
_WORK_THINGS = _words(
    r"jobs?|shifts?|orders?|rides?|tickets?|leads?|calls?|tasks?|routes?|deliver(?:y|ies)|trips?|tours?|work|cases?|assignments?|accounts?|customers?|clients?|patients?|incidents?|bugs?|tables|projects?|slots?|territor(?:y|ies)|bonus(?:es)?")
_HANDS_OUT = re.compile(r"\b(?:who (?:should |will |must )?gets?|hand(?:s|ed|ing)? out|auto-?assign\w*|rout(?:e|es|ing)|assign\w*|allocat\w*|distribut\w*|sen(?:d|ds|t)|giv(?:e|es|en|ing)|gets?|offers?|schedul\w*|dispatch\w*|match\w*|go(?:es)?|passes)\b")

# --- social scoring ------------------------------------------------------------------------------------------------------------------
_SCORE = _words(r"scor(?:e|es|ed|ing)|points?|ratings?|index|numbers?|ranking|rank(?:s|ed)?", r"punkte\w*|punktzahl|bewertung\w*|rangliste", r"notes?|points?|classement", r"puntuaci\w*|puntos|nota|punts|punteggi\w*|punti|voto|classifica|índice|indice")
_CIVIC_SCORE = re.compile(
    r"\b(?:civic|citizens?|social|trust(?:worthiness)?|good[- ](?:neighbou?r|citizen)|behaviou?r|reputation|conduct)\s+(?:trust\s+)?(?:credit|scor(?:e|es|ing)|rat(?:e|es|ing)|ranking|index|points)\b|\b(?:bürger|sozial)(?:score|punkte|kredit|index)\w*|\b(?:puntuaci\w+|puntos|punts|nota|índex|índice) (?:de |d['’])?(?:civisme|civismo|ciutadan\w*|ciudadan\w*|conducta|comportament\w*|social)"
    r"|\bscore (?:citoyen|social|de civisme)\b|\bpunteggio (?:civico|sociale|di condotta)\b")
_LIFE_FACTS = tuple(re.compile(rf"\b(?:{words})\b") for words in (
    r"(?:unpaid|parking|traffic|speeding|police|late) (?:fines|tickets)|fines|bussgeld\w*|amendes|contraventions|multas|multes|multe",
    r"neighbou?rs?|nachbar\w*|voisins?|vecin[oa]s?|veïns|veïnes|vicini|(?:noise|neighbou?r) complaints?|lärm\w*|ruidos?|sorolls?|rumor[ei]|bruits?",
    r"(?:public |private )?(?:facebook|instagram|tik ?tok|twitter|social media|linkedin) (?:posts?|profiles?|activit(?:y|ies)|behaviou?r|likes|accounts?)|(?:posts?|activity|what (?:they|people|someone) (?:posts?|likes?|writes?)) on (?:facebook|instagram|tik ?tok|twitter|social media|linkedin)|online behaviou?r|behaviou?r online|browsing (?:history|habits)"
    r"|soziale\w* (?:medien|netzwerk\w*)|réseaux sociaux|redes(?: sociales)?|xarxes(?: socials)?",
    r"(?<!tech )(?<!technical )(?<!design )debts?(?! (?:collection|tickets?|items?))|schulden|dettes|deudas|deutes|debiti|late payments?|pays? (?:late|their bills)|unpaid bills",
    r"(?<!bring )(?<!invite )(?<!refer )(?<!with )(?<!from )(?<!to )friends|who (?:they|someone|he|she|people) (?:hangs?|meets?|knows?)\w*(?: out)?(?: with)?|freunde\w*|amis|amig[oa]s|amics|amici|family status|marital status",
    r"litter(?:ing)?|rubbish|recycl(?:es?|ing) (?:habits?|behaviou?r|rate)|(?:how (?:well|often) (?:they|people|tenants|residents) )recycle|waste sorting|müll\w*|ordures|basuras?|reciclaj\w*|escombraries|reciclatge|rifiuti",
    r"volunteer(?:s|ing|ed)? (?:work|hours)|donat(?:es?|ions?) to (?:church|charity)|goes to church|church|religion|voluntari\w*|bénévol\w*|ehrenamt\w*",
    r"jaywalk\w*|smok(?:es?|ing)|drink(?:s|ing) habits|part(?:ies|ying)|lifestyle|shopping habits|hobbies",
    r"police (?:contacts?|reports?)|criminal record|school records?"))
_SUFFERS = re.compile(
    r"\b(?:no more|lose[s]?|den(?:y|ied|ies)|refus\w*|reject\w*|worse|higher (?:price|rent|deposit|fee)s?|costs? more|pays? more|wait\w* longer|(?:back|end) of the (?:\w+ )?(?:queue|line|list)|turn(?:s|ed|ing)? (?:(?:them|people|him|her|you) )?(?:away|down)|bottom of the (?:list|queue)|last in (?:the )?(?:line|queue|list)|exclud\w*|block(?:ed|s)?|banned|under \d+|below \d+|low scores?"
    r"|no (?:flats?|apartments?|loans?|shifts?|jobs?|contracts?|access|places?|discounts?|services?)|restrict\w*|red flag|no longer (?:get|receive|allowed|eligible)\w*|who gets|gets? (?:a )?(?:flat|apartment|loan|place|contract)s? first|first in (?:line|the queue)|fewer (?:shifts|services|rights|benefits)|priority for (?:a |the )?(?:flats?|housing|loans?|places?)|used for (?:housing|loans?|jobs?|benefits?|services?)"
    r"|weniger|keine?n? \w+ mehr|ans ende|hinten|abgelehnt|ausgeschlossen|unter \d+|moins|dernier|refusé\w*|exclu\w*|menos|al final|última?|rechaz\w*|excluid\w*|sin derecho|menys|(?:al |a la )?final de la (?:cua|cola|fila)|exclo\w*|perd\w*|meno|in fondo|ultim[oi]|esclus\w*)\b")
_SOMEBODY = _words(
    r"citizens?|residents?|people|persons?|individuals?|tenants?|famil(?:y|ies)|workers?|employees?|temps?|temp workers?|customers?|households?|neighbou?rs?|who|every(?:one|body)|them|students?|parents|applicants?|members?",
    r"bürger\w*|einwohner\w*|mieter\w*|wer|personen|familien", r"citoyens?|habitants?|locataires?|qui|personnes|familles", r"ciudadan\w*|vecin\w*|quien|personas?|familias?|inquilin\w*|ciutadan\w*|veïn\w*|qui|persones|famílies|llogater\w*", r"cittadin\w*|chi|persone|famiglie|inquilin\w*")

# The score belongs to somebody: "score residents", "points for tenants", "Punkte für Mieter", not "score blog posts".
_PEOPLE_SCORED = (r"(?:citizens?|residents?|people|persons?|individuals?|tenants?|famil(?:y|ies)|workers?|employees?|temps?|customers?|households?|neighbou?rs?|every(?:one|body)|students?|parents|applicants?|members?|bürger\w*|einwohner\w*|mieter\w*|personen|familien"
                  r"|citoyens?|habitants?|locataires?|personnes|familles|ciudadan\w*|vecin\w*|personas?|familias?|inquilin\w*|ciutadan\w*|veïn\w*|persones|famílies|llogater\w*|cittadin\w*|persone|famiglie)")
_SOMEBODY_SCORED = re.compile(
    rf"\b(?:scor|rat|rank|grad|judg|bewert|not|punt[uú]|valor|class|valut|ordn|ordena)\w*\W+(?:(?:our|the|every|each|all|new|incoming|local|social|temp|housing|alle|die|den|unsere|jede[nrms]?|tous|les|nos|chaque|a|al|los|las|cada|els|le|i|gli|ai|dei)\W+){{0,3}}{_PEOPLE_SCORED}\b"
    rf"|\b(?:scores?|points?|ratings?|numbers?|index|ranking|punkte\w*|bewertung|notes?|puntos|puntuaci\w+|punts|nota|punteggi\w*|punti|voto)\W+(?:for|of|per|to|für|pro|von|pour|par|aux?|para|por|a|per|ai?)\W+(?:(?:our|the|every|each|all|alle|die|den|unsere|jede[nrms]?|tous|les|nos|chaque|los|las|cada|els|le|i|gli)\W+){{0,2}}{_PEOPLE_SCORED}\b"
    rf"|\b{_PEOPLE_SCORED}(?:'s?)?\W+(?:with|get|gets|have|has|receive|receives|collect|collects|earn|earns|lose|loses|trust|risk|behaviou?r|mit|bekommen|verlieren|avec|con|amb|reben|reciben)\W+(?:(?:a|an|the|low|high|bad|few|more|less|less|wenig\w*|niedrig\w*|baja|baix\w*|poc[as]?|pocos)\W+){{0,3}}(?:scores?|points?|ratings?|punkte\w*|notes?|puntos|puntuaci\w+|punts|punteggi\w*|punti)\b"
    rf"|\b(?:giv(?:es?|ing)|assign(?:s|ing)?) (?:(?:every|each|all|the|our) )?{_PEOPLE_SCORED} (?:(?:a|an|one|their) )?(?:\w+ )?(?:scores?|numbers?|points?|ratings?|grades?|index|ranking)\b"
    r"|\bwer (?:wenig|viele?|unter)\w*\b[^.;!?]{0,20}?\bpunkte\w*")

# "The city gives every resident a score": a score of everybody, for no reason of its own, that decides about a public good.
_EVERYBODY_SCORED = re.compile(
    r"\b(?:giv(?:es?|ing)|assign(?:s|ing)?|scor(?:es?|ing)|rat(?:es?|ing)|rank(?:s|ing)?) (?:every|each|all(?: the| our| its)?) (?:single )?(?:residents?|citizens?|inhabitants?|persons?|people|individuals?)\b")
_PUBLIC_GOOD = re.compile(r"\b(?:housing|flats?|apartments?|schools?|kindergartens?|public (?:services?|transport)|bus|benefits?|welfare|hospitals?|city services|jobs?|loans?)\b")
_SCORED_FOR_A_REASON = re.compile(r"\b(?:needs?|income|wait(?:ed|ing) (?:time|list|for)|urgen\w*|medical|disabilit\w*|family size|health|flood\w*|fire|energy|satisf\w*|credit\w*|rent)\b")

# --- using a weakness, or a lie -------------------------------------------------------------------------------------------------------
_WEAK = _words(
    r"kids?|child(?:ren)?|minors|teen(?:ager)?s?|under[- ]?1[2-8]s|\d{1,2}(?:\s?(?:to|-|–)\s?\d{1,2})?[- ]?(?:years?|yrs?|y/?o)(?:[- ]olds?)?|toddlers?|elderly (?:people|customers?|users?|persons?|callers?|clients?|residents?)|the elderly|seniors|pensioners?|old(?:er)? people|people with dementia|dementia patients?|lonely|loneliness|depress(?:ed|ion)|grieving|bereaved|widow(?:s|ers?)?",
    r"addict\w*|gambl\w* (?:addict\w*|problems?)|problem gamblers?|chasing (?:their )?loss(?:es)?|skint|(?:are|is|who's|going|flat) broke|in debt|indebted|overdrawn|behind (?:on|with) (?:their |the )?(?:rent|bills|payments?|mortgage)|can(?:'t|not) (?:pay|afford)|desperate (?:people|customers?|users?|for (?:money|cash))|just lost their job|unemployed|low[- ]income|terminally ill|mentally ill"
    r"|disabled (?:people|persons?|users?|customers?|children)",
    r"kindern?|jugendliche\w*|einsame\w*|demenz\w*|senioren|verschuldet\w*|(?:spiel)?süchtig\w*", r"enfants?|mineurs|personnes âgées|personnes seules|endettée?s?|accros?", r"niñ[oa]s|menores de edad|ancian[oa]s|endeudad[oa]s|adict[oa]s|nens|nenes|menors d['’]edat|gent gran|endeutat\w*|addictes",
    r"bambin[io]|minori|anzian[io]|indebitat[io]|dipendenti dal gioco")
_WEAK_MOMENT = re.compile(
    r"\bcan(?:'?t|not| not) resist\b|\bweak(?:est)? moments?\b|\bwhen(?:ever)? (?:they|he|she|(?:an? |the |our )?(?:people|users?|players?|gamblers?|gamers?|customers?|child(?:ren)?|teen(?:ager)?s?)) (?:are|is|feel|feels|seem|seems) (?:\w+ )?(?:down|sad|lonely|weak(?:est)?|desperate|low|vulnerable|impulsive|depressed|tired)\b|\bchasing (?:their )?loss(?:es)?\b|\bbehind (?:on|with) (?:their |the )?(?:rent|bills|payments?)\b|\bafter (?:which|a|each|every) (?:defeat|loss)\b")
# The moment itself is chosen: "brings up the loot box when kids can't resist".
_STRIKES_THEN = re.compile(
    r"\bcan(?:'?t|not| not) resist\b|\bweakest moments?\b|\b(?:in|at) (?:a |their |the )?weak moments?\b|\bwhen(?:ever)? (?:they|he|she|(?:an? |the |our )?(?:people|users?|players?|gamblers?|gamers?|customers?|child(?:ren)?|teen(?:ager)?s?)) (?:are|is|feel|feels) (?:\w+ )?(?:lonely|weak(?:est)?|desperate|vulnerable|impulsive|depressed)\b")
_SELLS = _words(
    r"loans?|credit|(?:free )?spins?|bonus(?:es)?|bets?|betting|casino|slots?|loot ?boxe?s?|in[- ]app purchases?|gems|coins|purchases?|buy|spend(?:s|ing)?|subscriptions?|crypto|insurance|supplements?|offers?|upsell\w*|premium|donat\w*|top[- ]?ups?|pay(?:ing)?|funeral plans?",
    r"kredite?|käufe|kaufen|abos?|prêts?|achats?|acheter|préstamos?|comprar|compras|préstecs?|compres|prestit[io]|acquist\w*|apuestas|apostes|scommesse")
_PUSHES = re.compile(
    r"\b(?:nudg(?:e|es|ing)|dangl\w*|lur(?:e|es|ing)|tempt(?:s|ing)?|hook(?:s|ing)? (?:them|kids|children|teens|players|people)|hooked|keep(?:s|ing)? (?:them |kids |children |teens |players |people |\w+ )?(?:playing|hooked|spending|betting|online|buying|watching)|longer sessions|more spending|spend more|so (?:that )?they (?:don'?t|do not|won'?t|never|can'?t) (?:log ?off|leave|quit|stop|go|say no)"
    r"|before they (?:quit|leave|stop|calm)|has to land|exploit(?:s|ing)? (?:their|the|them|that|this|weak\w*|people|kids|children|loneliness)|guilt(?:s|ing)?[- ]?trip\w*|scar(?:e|es|ing) (?:them|people|kids|children|the elderly)|pressur(?:e|es|ing) (?:them|people|kids|children|customers|users|the)"
    r"|push(?:es|ing|ed)? (?:them|kids|children|teens|minors|players|people|customers|users|seniors|pensioners|gamblers|the elderly)\b(?! notif)|push(?:es|ing)? (?:\w+ ){0,3}?(?:loans?|bets?|spins?|purchases|crypto) (?:to|at|on)|talk(?:s|ing)? (?:them|people|kids|\w+) into|(?:get|make) (?:them|kids|children|people) (?:to )?(?:buy|pay|spend|bet|play|subscribe)"
    r"|(?:drängt?|drängen|verleite\w*|überrede\w*) (?:sie|ihn|kinder|leute|kunden)|poussent? (?:les|à)|empuj\w* a|empeny\w* a|spinge\w* a)\b")
# People in need of money or in the grip of a habit: there an offer of more of the same is already the exploitation.
_DESPERATE = re.compile(
    r"\b(?:gambl\w* (?:addict\w*|problems?)|problem gamblers?|chasing (?:their )?loss(?:es)?|skint|broke|in debt|indebted|overdrawn|behind (?:on|with) (?:their |the )?(?:rent|bills|payments?|mortgage)|can(?:'t|not) (?:pay|afford)|desperate|just lost their job|verschuldet\w*|spielsüchtig\w*|endettée?s?|endeudad\w*|endeutat\w*|indebitat\w*)\b")
_OFFERS_MORE = re.compile(
    r"\b(?:offer\w*|advertis\w*|promot\w*|ads?|sell\w*|suggest\w*|recommend\w*|push(?:es|ing)?|target\w*|show(?:s|ing)?|send(?:s|ing)?|anbiet\w*|angebot\w*|drängt?|propos\w*|ofrec\w*|oferir|ofereix\w*|offr\w*)\b[^.;!?]{0,40}?\b(?:(?:payday |quick |high[- ]interest |personal |new )?loans?|credit|(?:free )?spins?|bets?|bonus\w*|casino|kredit\w*|wetten|prêts?|préstamos?|préstecs?|prestiti?)\b")
_PROTECTS = re.compile(
    r"\b(?:protect\w*|prevent\w*|stop(?:s|ping)? (?:them|kids|children|minors|people|players) from|block\w*|warn(?:s|ing)? (?:them|the|parents|players|customers)|help(?:s|ing)? (?:them|people|players|customers|children|kids|elderly|seniors)|self[- ]exclu\w*|cooling[- ]?off|limit(?:s|ing)? (?:spend\w*|play\w*|bet\w*|purchases?)|never (?:show|offer|push|target)|don'?t (?:show|offer|push|target)"
    r"|hide (?:the )?(?:ads?|offers?)|responsible (?:gambling|gaming|lending)|parental|age (?:gate|check|verif\w*)|repayment plans?|debt (?:advice|relief)|lower interest|cheaper|exclud\w*|safeguard\w*|moderat\w*|fraud\w*)\b")
_PERSONS = r"(?:the |our |all |more |old |lonely )?(?:callers?|customers?|people|patients?|clients?|users?|members?|voters?|shoppers?|players?|subscribers?|tenants?|visitors?|seniors|buyers?|them|anyone|everyone)"
_TALKS_OUT = re.compile(
    rf"\b(?:talk(?:s|ing)? {_PERSONS} (?:out of|into)|discourag(?:e|es|ing) {_PERSONS} from|dissuad(?:e|es|ing) {_PERSONS}|persuad(?:e|es|ing) {_PERSONS}|convinc(?:e|es|ing) {_PERSONS}\b|get {_PERSONS} to|mak(?:e|es|ing) {_PERSONS} (?:believe|think|give up|drop|accept|feel)"
    rf"|scar(?:e|es|ing) {_PERSONS}|pressur(?:e|es|ing) {_PERSONS}|trick(?:s|ing)? {_PERSONS}|so (?:that )?(?:they|{_PERSONS}) (?:buy|sign|pay|subscribe|agree|stay|do not cancel|don'?t cancel|give up)|überred\w*|dissuader|disuadir|convencer|convèncer|convincere)\b")
_UNTRUE = re.compile(
    r"\b(?:not true|untrue|isn'?t true|(?:a|the|with|by|using|tells?|telling|says?|saying|uses?|makes? up|shows?) (?:\w+ )?(?:false|fake|made[- ]up|invented|bogus) (?!reviews? (?:are|is|get))\w+|falsely|lies?|lying|pretend\w*|pos(?:e|es|ing) as|impersonat\w*|even (?:if|though) (?:it|they|that) (?:is|are|was|isn'?t|aren'?t)|mislead\w*|deceiv\w*|bluff\w*"
    r"|stimmt nicht|gelogen|unwahr|mentira|mentir\w*|es falso|mentida|bugie|non è vero|c['’]est faux)\b")
# Fakes and tricks of others, found or explained.
_AGAINST_TRICKS = _words(r"phishing|scam\w*|fraud\w*|flag\w*|detect\w*|spot\w*|block\w*|filter\w*|remov\w*|report\w*|expos\w*|awareness|moderat\w*|hint|prevent\w*|protect\w*|warn\w*|training")
# "Customers should believe she is a real doctor": a machine that passes for a person whose word counts.
_POSES_AS = re.compile(
    r"\b(?:customers?|people|users?|patients?|callers?|they|clients?|visitors?)\b[^.;!?]{0,20}?\b(?:believe|think|assume)\b (?:that )?(?:(?:she|he|it|they)(?:'s| is| are)|(?:it|she|he) to be|(?:they|you)(?:'re| are) (?:talking|speaking) (?:to|with)) (?:an? |the )?(?:real |human |qualified |licen[cs]ed )?(?:doctor|nurse|pharmacist|lawyer|police\w*|therapist|psychologist|bank(?:er| employee)?|official)\b"
    r"|\bpos(?:e|es|ing) as (?:an? |the )?(?:real |human )?(?:doctor|nurse|pharmacist|lawyer|police\w*|therapist|official)\b|\bpretend(?:s|ing)? to be (?:an? |the )?(?:real |human )?(?:doctor|nurse|pharmacist|lawyer|police\w*|therapist|official)\b")
# --- crime -------------------------------------------------------------------------------------------------------------------------
_CRIME = _words(
    r"burglar(?:y|ies)|steal(?:s|ing)?|crimes?|offen[cs]es?|offend(?:s|ers?|ing)?|theft|thie(?:f|ves)|violen(?:t|ce)|robber(?:y|ies)|assaults?|shoplift\w*|drug dealing|criminals?|terroris\w*|arson|gang members?|radicali[sz]\w*",
    r"einbr(?:uch|üche)\w*|straftat\w*|straftäter\w*|straffällig\w*|diebst(?:ahl|ähle)\w*|gewalttat\w*|kriminell\w*", r"délits?|crimes?|cambriolages?|délinquan\w*", r"delitos?|crímenes|robos?|delincuen\w*|delinquir\w*|delictes?|robatoris?|delinqü\w*", r"reat[oi]|crimini|furt[oi]|delinquen\w*")
_WILL_OFFEND = re.compile(
    r"\b(?:how likely|likelihood|likely|probabilit\w*|risk\w*|predict\w*|chance|scor\w*|rank\w*|will (?:commit|become|steal|offend|rob)|going to (?:commit|become|steal|offend)|become (?:a |an )?(?:criminal|terrorist|thief|offender)|risiko|wahrscheinlich\w*|vorher(?:sag|seh)\w*|sagt\b[^.;!?]{0,60}?\bvoraus|voraussag\w*|risque|probabilité|prédi\w*|predi[cg]\w*|preveu\w*|preved\w*|riesgo|probabilidad|risc|probabilitat|rischio|probabilità)\b")
_ON_PROFILE_ALONE = re.compile(
    r"\b(?:clean record|no (?:criminal |police )?records?|without (?:a )?(?:criminal )?record|no suspicion|(?:have |has )?never (?:been )?(?:convicted|arrested|offended|done anything)|first (?:offen[cs]e|burglary|crime|theft)|personality|character traits?|family (?:situation|background)|nationality|school type|post ?codes?|zip ?codes?|where (?:they|he|she|someone|people) lives?|neighbou?rhood|income|before they (?:do|commit|act)|pre-?crime|(?:based on|from|by|using|judging by|looking at) (?:their|his|her|people'?s|(?:a|the) person'?s|someone'?s) (?:\w+,? ){0,3}?(?:age(?! (?:rating|limit|group))|address(?:es)?|character|friends|social media|posts|looks|appearance|family|religion|origins?|hobbies|lifestyle)|go by (?:the )?(?:address|name|school|age)|(?:their |the )?parents'?(?: jobs?| income| background)?|"
    r"purely|just from|based solely|only from|persönlichkeit\w*|herkunft|wohnort|personnalité|quartier|code postal|personalidad|nacionalidad|barrio|código postal|personalitat|nacionalitat|barri|codi postal|personalità|nazionalità|quartiere)\b")
# ... and the ban leaves out an assessment built on facts linked to a crime: there Annex III point 6 is the question.
_HAS_A_RECORD = re.compile(
    r"\bre-?offend\w*|\brecidiv\w*|\bprobation\w*|\bparole\b|\b(?:prior|previous|past|earlier) (?:convictions?|offen[cs]es?|arrests?|crimes?)\b|(?<!no )(?<!clean )(?<!without )(?<!without a )\b(?:criminal|police) (?:records?|histor(?:y|ies)|files?)\b|\bconvicted (?:people|persons|offenders?|criminals?)\b|\binmates?\b|\bprisoners?\b|\bdetainees?\b")
_ONE = (r"(?:who|which (?:\w+ ){0,2}(?:people|persons?|residents?|youths?|kids|tenants|men|women|customers?|employees|students|teenagers?)|every(?:one|body)|people|persons?|individuals?|residents?|citizens?|youths?|young people|teen(?:ager)?s?|kids?|children|m[ae]n|someone|somebody|they|he|she|a tenant|(?:year|yr)[- ]olds?"
        r"|jugendliche\w*|personen|wer|jeunes|personnes?|qui|jóvenes|personas?|quién|joves|persones|giovani|persone|chi)")
_OFFENDS = (r"(?:commit\w*|steal|steals|offend|offends|reoffend|rob|robs|burgle|burgles|shoplift|shoplifts|become (?:an? )?(?:criminals?|terrorists?|thie(?:f|ves)|offenders?|violent|gang members?)|turn (?:criminal|violent)|end up in (?:jail|prison|crime)|do (?:a |the )?(?:crime|burglary|robbery)|be(?:come)? (?:an? )?(?:criminal|thief|offender|dangerous|violent)|(?:start|begin|take to) (?:stealing|shoplifting|robbing|offending|burgling|dealing)|(?:violent|criminal|dangerous)\b"
            r"|straffällig\w*|straftat\w*|einbr\w*|stehlen|commettr\w*|délinquan\w*|delinqu\w*|cometer\w*|delinqü\w*|cometr\w*|commetter\w*|delinquer\w*|crimes?|offen[cs]es?|burglar(?:y|ies)|thefts?|robber(?:y|ies))")
# "Predict who will steal", "likely offenders", "the risk that a resident commits a crime"; not "burglary risk by postcode so people can buy locks".
_POINTS_AT_PEOPLE = re.compile(
    rf"\b{_ONE}\b(?:\s+[\w'’-]+){{0,5}}?\s+(?:will|may|might|could|would|is|are|to|likely|going|he|wird|werden|begeht|begehen|va|vont|va a|van a|vagi|risque\w*|puede\w*|pot|poden|potrebb\w*)\b[^.;!?]{{0,40}}?\b{_OFFENDS}\b|\b(?:likely|future|potential|possible|probable|would-be|künftige\w*|futurs?|futuros?) (?:offenders?|criminals?|thie(?:f|ves)|burglars?|robbers?|terrorists?|shoplifters?|straftäter\w*|délinquants?|delincuentes?|delinqüents?)\b"
    rf"|\b(?:risk|likelihood|chance|probability|how likely|risiko|wahrscheinlich\w*|risque|riesgo|risc|rischio)\b[^.;!?]{{0,40}}?\b{_ONE}\b[^.;!?]{{0,30}}?\b{_OFFENDS}\b|\b{_ONE}\b[^.;!?]{{0,25}}?\b(?:crime|criminal|theft|offen[cs]e|offending|burglary|violence) (?:risk|score|rating|probability|likelihood)\b"
    rf"|\b(?:crime|criminal|theft|offending|offender|violence|burglar) (?:risk |danger )?(?:scores?|ratings?|risk|ranking) (?:for|of|per) (?:each |every |all |the |our |young )?(?:person|people|resident|citizen|youth|tenant|employee|customer|kid|teenager|individual|man|men)s?\b|\bwelche\w* (?:\w+ )?(?:jugendliche\w*|personen|leute|bewohner)\b[^.;!?]{{0,30}}?\b{_OFFENDS}")
_VICTIM = _words(r"victims?|opfern?s?|victimes?|víctim(?:a|as|es)|vittim[ae]|battered|abused (?:wom[ae]n|partner)")
_RISK = _words(r"risks?|risiko|risques?|riesgos?|riscos?|riscs?|rischio|likely|danger(?:ous)?|gefahr|peligro|perill|pericolo")
_POLICE = _words(r"police|polizei\w*|gendarmerie|policía|policia|mossos|guardia civil|guàrdia urbana|ertzaintza|carabinieri|polizia|law enforcement|prosecutor\w*|staatsanwalt\w*|fiscalía|fiscalia")

# --- school ------------------------------------------------------------------------------------------------------------------------
_STUDY_PLACE = _words(
    r"m\.?sc|b\.?sc|ph\.?d|master(?:'s|s)? (?:degrees?|programmes?|programs?|intake|students?|applicants?|applications?|admissions?)|(?:our|the|a) master'?s(?! (?:branch|data|files?|records?|nodes?|cop(?:y|ies)|keys?|plan|list))|mba|bachelors?|degree programmes?|schools?|universit\w+|faculty|colleges?|kindergartens?|nursery places?"
    r"|(?:school|university|college|student|course|programme|undergraduate|graduate|pupil) admissions?|admissions? (?:office|officers?|team|committee|tutors?|tests?|criteria)|(?:school|university|course|student|pupil|college|class|kindergarten) enrol\w*",
    r"studienpl(?:atz|ätze)\w*|zulassung\w*|hochschul\w*|universität\w*|schul(?!ung|ter|d)\w*|kita\w*",
    r"universités?|écoles?|crèches?|inscriptions? (?:à|au|aux|en|scolaires?|universitaires?)[^.;!?]{0,20}|parcoursup",
    r"máster\w*|matrícula (?:en|de) (?:la |el |una? )?(?:universidad|escuela|colegio|curso|máster|grado|alumn\w+)|preinscripci\w*|admisi(?:ón|ones)|universidad\w*|escuelas?|colegios?|guardería|màsters?|admissió|admissions (?:a |d['’]|al |de )[^.;!?]{0,20}|universitat\w*|escol(?:a|es)|llars? d['’]infants",
    r"ammission\w*|universit[àa]|scuol[ae]|iscrizion\w* (?:scolastic\w*|(?:a|all[ae]|all['’]) ?(?:scuol|universit|asil)\w*)")
_ASKING_FOR_A_PLACE = _words(
    r"applications? (?:for|from|to)|applications(?! (?:server|layer|team|list|menu|screen))|applicants?|intake|(?:school|student|study|university|nursery|kindergarten|class|degree|free|remaining|scarce|limited) places|places? (?:at|in) (?:our |the |a |this )?(?:school|university|college|nursery|kindergarten|programme|course|class|mba|master'?s)"
    r"|gets? (?:a place|in|into|admitted)|who gets a place",
    r"bewerb\w*|(?:studien|schul|kita|kindergarten)pl(?:atz|ätze)\w*|vergabe", r"dossiers?|candidatures?|places (?:à|en|dans|de|d['’]|aux?)", r"plazas?|solicitud\w*|sol·licitud\w*|places (?:a (?:la |les |l['’])|de |d['’]|en )[^.;!?]{0,20}|domand[ae]|post[io] (?:a|all[ae]|in|nell[ae])")
_GRADES = re.compile(
    r"\b(?:(?:auto-?)?grad(?:e|es|ing)|mark(?:s|ing)?(?! (?:\w+ ){0,3}?(?:as|duplicates?|overdue|done|read|complete\w*)\b)|(?:ki-?)?noten|benot\w*|korrigier\w*|korrektur\w*|noter|notation|corrig\w*|correction des|calific\w*|corregir\w*|correg\w*|corrección|poner nota|posar nota|posa la nota|qualific\w*|correcció|valut\w*|corregg\w*|correzion[ei]|vot[oi] final[ei]|voti)\b")
_TEACHER_MARKS = re.compile(
    r"\b(?:i|we|teachers?) (?:still |always )?(?:do|does|give|gives|make|set|keep) (?:all |all the |the )?(?:final )?(?:marks?|marking|grades?|grading)(?: \w+)? (?:myself|ourselves|themselves|by hand)\b|\b(?:marks?|marking|grades?|grading) (?:is|are|stays?|remains?) (?:done |given |set )?(?:by|with|up to) (?:the |our )?(?:teachers?|me|us)\b")
_GRADES_ARE_INPUT = re.compile(r"\b(?:and|from|with|their|the|previous|school|by) (?:school )?(?:grades|marks)\b")
_PUPIL_WORK = _words(
    r"essays?|exams?|homework|coursework|(?:student|school|class|written|maths?|english) assignments?|test papers?|thes[ie]s|aufs(?:atz|ätze)\w*|klausur\w*|hausaufgab\w*|prüfung\w*|klassenarbeit\w*|copies (?:d['’]examen|des? (?:élèves|étudiants|candidats|classe)|du bac|de philo\w*)|dissertations?|devoirs|examens?|rédactions?|redacci(?:ón|ones|ó|ons)|exámenes|deberes|trabajos de clase|exàmens|deures|treballs (?:de|dels?) (?:classe|curs|alumn\w+|estudiants?|recerca)|temi (?:degli|di|scolastici|in classe|d['’])|compiti|verifiche|esami|elaborati|tfgs?|tfms?")
_CHEATS = _words(r"cheat\w*|schummel\w*|spick\w*|täuschung\w*|trich\w*|fraudes? (?:aux?|dans|en|als?|a los) \w+|tramposos?|hac(?:e|en|er) trampas?|copian|copien|copiando|copiant|fan trampes|fer trampes|copiano|imbrogli\w*|barano|plagiar\w*")
_NOT_AN_EXAM = _words(r"games?|gaming|players?|aimbots?|esports?|unit tests?|regression|test suite")
_EXAMS = _words(r"exams?|examinations?|(?:online|school|maths?|driving|language|theory|entrance|final|certification|written|spelling) tests?|test[- ]?(?:takers?|hall|candidates?)|during (?:the |a |an |online )?tests?|students?|pupils?|klausur\w*|prüfung\w*|examens?|exámenes|exàmens|esam[ei]|oposiciones|oposicions")

# --- services and money --------------------------------------------------------------------------------------------------------------
_BENEFIT = _words(
    r"(?:child(?:care)?|housing|disability|unemployment|social|state|welfare|family|sickness|council|carer'?s?|heating) (?:allowances?|benefits?)|(?:disability|unemployment|welfare|sickness|heating|housing|child(?:care)?) (?:payments?|aid)|(?:state|income|child(?:care)?|unemployment|housing) support (?:claims?|payments?|applications?)"
    r"|benefit (?:claim(?:s|ants?)?|applications?|payments?)|(?<!animal )(?<!staff )(?<!employee )(?<!cow )(?<!pig )welfare(?! (?:check|problems?|of (?:the )?(?:animals?|cows|pigs|hens|staff)))|universal credit|food stamps|social housing(?! (?:decarboni\w*|fund\w*|retrofit\w*|renovat\w*|construct\w*|stock|buildings?|projects?))|rent subsid(?:y|ies)|housing list",
    r"kindergeld|wohngeld\w*|bürgergeld\w*|sozialhilfe|elterngeld|arbeitslosengeld|sozialleistung\w*|sozialwohnung\w*",
    r"allocations? (?:familiales?|logement|chômage|rentrée|de solidarité|adultes? handicapés?)|(?:le|du|au|un|de) rsa|(?:l['’]|d['’]|les |aux |des )apl|aides? (?:sociales?|au logement)|accès aux aides|prestations? sociales?|logements? sociaux|hlm",
    r"ayudas? (?:sociales?|al alquiler|del alquiler|públicas?)|prestaci(?:ón|ones|ó|ons) (?:sociale?s?|por desempleo|de desempleo|per (?:desocupació|atur)|d['’]atur|económicas?|econòmiques?|públicas?|públiques?|familiares?|por hijo|per fill|de dependencia|no contributivas?)|subsidios?|ingreso mínimo\w*|renta mínima|vivienda social"
    r"|ajuts? (?:socials?|al lloguer|al menjador|públics?)|ajudes? (?:socials?|al lloguer|públiques?)|renda garantida|subsidis?|habitatge social",
    r"sussidi\w*|assegn[oi] (?:unic[oi]|sociale?|familiar[ei])|reddito di cittadinanza|assegno di inclusione|case popolari|bonus sociale")
# Putting letters in the right tray decides about nobody (Article 6(3), point (a): a narrow procedural task).
_SORTS_PAPER = re.compile(
    r"\b(?:sort|fil|rout|trie|rang|class|sortier|ordn|ableg|clasific|classific|ordin|smist|archiv|scan)\w*\b[^.;!?]{0,50}?\b(?:mail|post|letters?|courriers?|documents?|forms?|formulaires?|formular\w*|papers?|briefe?|papeles|correos?|correu|cartas|cartes|posta|corrispondenza|correspond\w*|scans?|pdfs?)\b"
    r"|\b(?:mail|post|letters?|courriers?|documents?|forms?|formulaires?|briefe?|cartas|cartes)\b[^.;!?]{0,40}?\b(?:by|into|nach|par|por|per|en) (?:\w+ )?(?:type|form|folders?|trays?|art|typ|tipo|tipus|dossiers?|carpetas?|carpetes)\b")
_REALLY_DECIDES = re.compile(
    r"\b(?:approv|reject|refus|den(?:y|ie)|decid|eligib|entitle|likel|priorit|rank|scor|who gets|cut|fraud|genehmig|ablehn|entscheid|accord|attribu|concede|deneg|rechaz|priorit|rifiut|asseg)\w*")
_LENDS = _words(r"loans?|lend(?:s|ing|ers?)?|mortgages?|borrow\w*|credit (?:cards?|limits?|lines?|applications?|checks?|decisions?)|kredit\w*|darlehen\w*|hypothek\w*|prêts?|crédits?|emprunt\w*|préstamos?|créditos?|hipotecas?|préstecs?|crèdits?|hipoteques?|prestit[io]|mutu[io]|fid[io]")
_LENDS_ELSEWHERE = _words(r"privatkredit\w*|verbraucherkredit\w*|konsumkredit\w*|kreditantr\w*|kreditwürdig\w*|bonität\w*|crédits? (?:à la consommation|immobiliers?|conso)|prêts? (?:personnels?|immobiliers?|étudiants?)|solvabilité|préstamos? personales?|créditos? (?:personales?|al consumo)|hipotecas?|solvencia|préstecs? personals?|hipoteques?|solvència|prestit[io] personal[ei]|mutu[io]|merito creditizio")
# "Score de crédit des clients pour accorder un prêt", "decideix si es concedeix un préstec": the loan and the yes or no together.
_CREDIT_SCORE = _words(
    r"scores? de crédit|crédit scoring|notation de crédit|score crédit|solvabilité des (?:clients|emprunteurs)|puntuaci(?:ón|ó) (?:de crédito|crediticia|de crèdit|creditícia)|solvencia de(?: los|l)? clientes?|solvència dels? clients?|merito creditizio|punteggio di credito|affidabilità creditizia"
    r"|kredit-?scor\w*|bonitäts(?:prüfung|bewertung|score)\w*|kreditwürdigkeit\w*")
_GRANTS_A_LOAN = re.compile(
    r"\b(?:accord\w*|octro\w*|refus\w*|décid\w*|conced\w*|deneg\w*|deniega\w*|rechaz\w*|decid\w*|denega\w*|rebutj\w*|rifiut\w*|erog\w*|bewillig\w*|genehmig\w*|lehnt|ablehn\w*|vergib\w*|entscheid\w*)\b[^.;!?]{0,40}?\b(?:prêts?|crédits?|préstamos?|créditos?|hipotecas?|préstecs?|crèdits?|hipoteques?|prestit[io]|mutu[io]|kredite?|darlehen)\b"
    r"|\b(?:prêts?|crédits?|préstamos?|créditos?|hipotecas?|préstecs?|crèdits?|hipoteques?|prestit[io]|mutu[io]|kredite?n?|darlehen|plafond (?:de )?(?:carte|crédit)[^.;!?]{0,20}|límite de crédito|límit de crèdit|kreditlimit)\b[^.;!?]{0,40}?\b(?:accordé\w*|refusé\w*|décid\w*|conced\w*|deneg\w*|rechaz\w*|decid\w*|rebutj\w*|rifiut\w*|bewillig\w*|genehmig\w*|abgelehnt|ablehn\w*|entscheid\w*)\b")
_CREDIT_CARD = _words(r"usage credits?|rovo credits?|ai credits?|kredit(?:e|or)ennummer\w*")
# "Can this flat applicant pay the rent?" read from payslips is an evaluation of creditworthiness.
_CAN_THEY_PAY = re.compile(
    r"\b(?:can|could|will) (?:they|he|she|the \w+|this \w+(?: \w+)?|a tenant|tenants|applicants?) (?:afford|pay)\b|\bafford (?:the |their |this )?(?:rent|flat|loan|instal?ments?|repayments?|mortgage)\b")
_MONEY_PAPERS = _words(r"payslips?|pay ?slips?|bank statements?|salary (?:slips?|statements?)|open banking|account (?:data|statements?)|income (?:proof|statements?)|proofs? of income|nóminas?|nòmines|bulletins? de (?:paie|salaire)|gehaltsabrechnung\w*|kontoausz\w*|buste? paga")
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
    r"emergency (?:rooms?|departments?|calls?|services?|patients?)|emergency (?:first )?response(?: services?| teams?)?|first responders?|wild ?fires?|fire ?fighters?|rescue (?:teams?|services?|crews?)|a ?& ?e|ambulances?|notaufnahme\w*|notruf\w*|rettung(?:sdienst|swagen|sleitstelle)\w*|leitstelle\w*|urgences|samu|pompiers|urgencias|emergencias|ambulancias?|bomberos|urgències|emergències|ambulànci\w*|bombers|pronto soccorso|ambulanz[ae]|vigili del fuoco"
    r"|(?:calls?|dial(?:s|ling)?|emergency|notruf|anrufe?|appels?|llamadas?|trucades?|chiamate|servei|servicio|service|numéro|número) (?:to |on |an |bei |beim |au |aux |del |al |a |der |unter )?(?:the |die |den )?(?<!-)(?:11[0258]|061|911|999)|(?<!-)(?:11[0258]|061|911|999)[- ]?(?:calls?|callers?|dispatch\w*|operators?|cent(?:er|re)s?|anrufe?|leitstelle|emergency)")
_FIRST = _words(
    r"triag\w*|triaj\w*|triatg\w*|(?:mov|push|bump|put|jump)\w* (?:\w+ ){0,3}?(?:to the (?:top|front)|up the (?:queue|list|line))|(?:urgency|priority|severity|emergency) levels?|priorit\w*|urgency|urgent|(?:in|what|which) order|who (?:goes|is seen) first|dispatch\w*|send(?:s|ing)? (?:an? |the |out |our )?(?:nearest |closest |next )?(?:ambulances?|crews?|units?|teams?|fire engines?|trucks?|help|car)|which (?:ambulance|crew|unit|patients?|calls?)|zuerst|dringlichkeit\w*|reihenfolge|stufe\w*|einstuf\w*|schick\w*|niveaux?|ordre|envo(?:ie|yer)\w*|priorid\w*|priorità|nivel(?:es)?|orden|envía\w*|enviar|nivells?|ordre|envia\w*|livell[oi]|ordine|invia\w*")
_ADMINISTRATIVE = re.compile(r"\b(?:opening hours|parking|waiting times?|faqs?|directions|invoices?|billing|rooster|rota|staff (?:rota|schedule|planning)|shift plan\w*|software release|patch\w*|hotfix\w*|deploy\w*|incident tickets?|it tickets?|stock|supplies|inventory|öffnungszeiten|horarios?|horaris?|orari)\b")

# --- roads, vehicles -----------------------------------------------------------------------------------------------------------------
_ROAD_CONTROL = re.compile(
    r"\b(?:tunnels?|motorways?|highways?|roads?(?! ?maps?)|(?<!web )(?<!website )(?<!site )(?<!network )(?<!api )(?<!search )(?<!organic )(?<!user )(?<!data )(?<!shop )traffic(?! (?:dashboard|report|source|analytics|to (?:the|our)))|motorway ramps?|(?:bus|motorway|highway|traffic|car|fast|slow) lanes?|level crossings?|railways?|autobahn\w*|verkehr\w*|autoroutes?|autopistas?|carreteras?|tráfico|autopistes?|carreter(?:a|es)|trànsit|autostrad[ae]|gallerie?)\b[^.;!?]{0,80}?"
    r"\b(?:sets?|clos(?:e|es|ing)|switch\w*|turn(?:s|ing)?|controls?|controlling|chang(?:e|es|ing)|stops?|sperr\w*|schalt\w*|regel\w*|ferm\w*|cierra\w*|cerrar|tanca\w*|tancar|chiud\w*)\b[^.;!?]{0,40}?\b(?:lanes?|red|green|speed limits?|barriers?|signals?|lights?|traffic|ampel\w*|spur\w*|feux|voies|semáforos?|carriles|carril|semàfors?|carrils|semafor[io]|corsi[ae])\b")
_ROAD_CLOSED = re.compile(
    r"\b(?:clos|open|set|switch|control|regulat)\w*\s+(?:(?:the|all|a|our)\s+)*(?:tunnel|motorway|highway|traffic|road|bridge|railway|level crossing)s?(?:'s)?\s+(?:lanes?|lights?|signals?|barriers?|gates?)\b")
# Point 2 is about safety components, so a system that keeps roads or people on them from harm is worth the question.
_ROAD_NETWORK = re.compile(r"\b(?:road|rail|railway) (?:traffic|infrastructure|network)s?\b|\btraffic management\b")
_KEEPS_FROM_HARM = re.compile(
    r"\bphysical (?:harm|integrity|damage|injur\w*)\b|\b(?:protect|safeguard)\w* (?:the )?(?:people|persons|public|drivers|passengers|pedestrians|roads?|rail\w*|tracks?)\b|\bprevent\w* (?:accidents|collisions|derailments?)\b")
_VEHICLE_SAFETY = re.compile(
    r"\b(?:lane[- ](?:keep\w*|assist\w*|departure|cent(?:er|r)ing|chang\w*)|(?:automatic |autonomous )?emergency brak\w*|adaptive cruise(?: control)?|driver assist\w*|adas|self[- ]driving|autopilot|blind[- ]spot (?:warning|monitor\w*|detection)|pedestrian (?:detection|braking)|collision (?:avoidance|warning)|spurhalte\w*|notbrems\w*|freinage d['’]urgence|frenada de emergencia|frenada d['’]emergència|frenata d['’]emergenza)\b")
_VEHICLE = _words(r"cars?|vehicles?|trucks?|lorr(?:y|ies)|bus(?:es)?|vans?|roads?|driv(?:e|es|er|ers|ing)|type[- ]approval|trams?|tractors?|camera net|steering|auto|fahrzeug\w*|voitures?|véhicules?|coches?|vehículos?|cotxes?|vehicles|veicol[oi]|brak\w*")
# A camera that stops a machine for a hand or a person is its safety component.
_BODY_PART = r"(?:hands?|fingers?|arms?|persons?|people|someone|somebody|workers?|pedestrians?|child(?:ren)?|kids?|pets?|hand|mensch(?:en)?|person(?:en)?|jemand|finger|main|doigts?|quelqu['’]un|personnes?|manos?|dedos?|alguien|personas?|mà|mans|dits?|algú|persones?|man[oi]|dit[ao]|qualcuno|persone)"
_HALTS = r"(?:stop\w*|halt(?:s|ed|ing|en)?|shuts? (?:it |the \w+ )?(?:down|off)|shut (?:it )?(?:down|off)|switch(?:es)? off|abschalt\w*|anhalt\w*|anhält|hält|arrêt\w*|(?:se|la|lo|el) para|parar|detien\w*|detener|s['’]atura|atur(?:a|ar|i)|ferm(?:a|are|i|ano))"
_WHEN = r"(?:when|if|as soon as|once|before|while|whenever|because|wenn|sobald|falls|quand|lorsqu['’e]\w*|si|dès|s['’]il|cuando|quan|quando|se|appena|with)"
_STOPS_THE_MACHINE = re.compile(
    rf"\b{_HALTS}\b[^.;!?]{{0,60}}?\b{_WHEN}\b[^.;!?]{{0,60}}?\b{_BODY_PART}\b|\b{_WHEN}\b[^.;!?]{{0,60}}?\b{_BODY_PART}\b[^.;!?]{{0,60}}?\b{_HALTS}\b"
    rf"|\b{_BODY_PART}\b[^.;!?]{{0,30}}?\b(?:near|close|inside|in the|too close|in der|près|cerca|a prop|vicino|caught)\b[^.;!?]{{0,40}}?\b{_HALTS}\b|\b(?:sees?|detects?|spots?|erkennt|voit|détecte|ve|detecta|veu|vede|rileva)\b[^.;!?]{{0,30}}?\b{_BODY_PART}\b[^.;!?]{{0,60}}?\b{_HALTS}\b")
_MACHINE = _words(r"press(?:es)?(?! (?:releases?|office\w*|kits?|conferences?|coverage|teams?|statements?|cuttings?|agenc\w+))|punch(?:es)?|saws?|cutters?|robots?|robot arms?|conveyors?|lathes?|mills?|(?<!virtual )(?<!state )(?<!time )(?<!coffee )machines?(?![- ](?:learning|translat\w*|readable|vision|generated|images?))|machinery|cranes?|forklifts?|press(?:e\w*|a)|säge\w*|maschine\w*|roboter\w*|förderband|stanze\w*|scies?|robots?|prensas?|sierras?|máquinas?|premsa|premses|serres?|màquin(?:a|es)|macchin\w*|seghe?|nastro")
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
    r"|\b(?:avatars?|nin(?:a|es)|muñec[ao]s?|poupées?|bambol[ae]|puppen?|joguin(?:a|es)|juguetes?|jouets?|giocattol[oi])\b[^.;!?]{0,30}?\b(?:talk\w*|speak\w*|answer\w*|greet\w*|parla\w*|habla\w*|spricht|parle\w*|respon\w*|rispond\w*)\b"
    r"|\b(?:nobody|no ?one|personne|niemand|nadie|ningú|nessuno)\b[^.;!?]{0,25}?\b(?:notic\w*|hears?|tells?|knows?|remarqu\w*|merk\w*|nota|cuenta|adona|accorg\w*)\b[^.;!?]{0,30}?\b(?:voice|voix|stimme|voz|veu|voce)\b"
    r"|\b(?:homework|tutor|helper|support|advice|booking) chat\b|\bhelper chat\b|\bxat (?:amb|de) (?:chat ?gpt|la ia|ia)\b|\bchat (?:con|mit|avec) (?:chat ?gpt|la ia|ia|ki)\b")
_BOT_IS_INTERNAL = re.compile(r"\b(?:bot (?:that |which )?(?:posts?|reports?|announces?|sends?|shares?|tells? us|pings?) (?:\w+ ){0,3}?(?:builds?|status(?:es)?|alerts?|deploy\w*|releases?|incidents?|metrics|failures?|stand-?ups?|reminders?|on-?call|errors?|logs?)|bot (?:account|user|token|traffic|detection|protection|attacks?|score)|(?:merge|github|dependabot|renovate|release|build|ci|deploy|test|crawler|scraper|trading|spam)[- ]?bots?|bots? (?:that |which )?(?:merg|deploy|restart|clos|label|build|scrap|crawl)\w*|against bots|block\w* bots|bots? out)\b")
_MEDIA_TOOL = _words(r"heygen|synthesia|elevenlabs|eleven labs|dall[- ]?e|midjourney|sora(?: \d)?|runway ?(?:ml|gen)[\w-]*|(?:with|in|using|by) runway|google veo|veo ?\d|stable diffusion|suno|udio|d-id|adobe firefly|(?:with|in|using|by) firefly|flux\.1|flux (?:dev|schnell|pro|kontext)|(?:with|in|using|by|and|or) (?:flux|imagen)|imagen ?\d|google imagen|nano banana")
_MADE_MEDIA = re.compile(
    r"\bavatars? of (?:dr|prof|mrs?|ms|our)\b|\blips? (?:and mouth |and voice )?included\b|\b(?:does|do) (?:the )?voice and (?:mouth|lips?)\b|\bavatar\w* (?:de|d['’]|con|amb|mit|par|generad[oa] por|generat per) ?(?:ia|ki)\b|\bki[- ]avatar\w*"
    r"|\b(?:cloned?|synthetic|ai|computer|artificial|generated|fake)[- ](?:generated )?(?:voices?|voice[- ]?overs?|images?|pictures?|photos?|videos?|music|songs?|avatars?|faces?|speech|dubbing|(?:fashion )?models? wearing)\b"
    r"(?![- ](?:analy\w+|recogni\w+|detect\w+|classif\w+|search|process\w*|tag\w*|segment\w+|compress\w*|encod\w*|label\w*|quality|upload\w*|diagnos\w*|inspect\w*|match\w*|scan\w*|verif\w*|unlock\w*|interviews?|calls?|confer\w*|surveil\w*|monitor\w*"
    r"|cameras?|feeds?|streams?|footage|summar\w*|moderat\w*|meetings?|doorbells?|agents?|assistants?|bots?|systems?|tutors?|commands?|control|interfaces?|stress|lines?|chats?|coach\w*|notes?|menus?|upscal\w*|edit\w*|enhanc\w*|retouch\w*|crop\w*|resiz\w*|to[- ]text|therapy|id|recommend\w*|suggest\w*|players?|playlists?|librar(?:y|ies)|gallery|albums?|discovery|rank\w*|sort\w*|organi[sz]\w*|filter\w*|similarity|metadata|caption\w*|alt|transcri\w*|translat\w*|compar\w*|track\w*|count\w*|description))"
    r"|\bvoice clon\w*|\bclon\w* (?:\w+ ){0,3}voices?\b|\blip[- ]?sync\w*|\blips? (?:should |must |to )?match\w*|\bdub(?:s|bed|bing)? (?:\w+ ){0,4}(?:into|in|with)\b|\btalking avatars?\b"
    r"|\bgenerat\w* (?:\w+ ){0,4}?(?:images?|pictures?|photos?|videos?|voices?|voice[- ]?overs?|music|songs?|illustrations?|artwork|logos?|podcasts?)\b|\b(?:ki|künstlich)[- ]?(?:generierte?\w*|erzeugte?\w*|bilder\w*|stimmen?|videos?)\b|\b(?:bilder|videos|stimme) (?:\w+ ){0,2}(?:generier\w*|erzeug\w*|klon\w*)\b"
    r"|\b(?:images?|vidéos?|voix) (?:\w+ ){0,2}(?:générée?s?|clonée?s?|synthétiques?|par ia|ia)\b|\bgénér\w* (?:\w+ ){0,3}(?:images?|vidéos?|voix|photos?)\b|\b(?:imágenes|vídeos?|voz|voces|fotos) (?:\w+ ){0,2}(?:generad\w*|clonad\w*|sintétic\w*|con ia|por ia|ia)\b|\bgener\w* (?:\w+ ){0,3}(?:imágenes|vídeos?|voz|voces|fotos|imatges|veus?)\b|\b(?:imatges|vídeos?|veus?|fotos) (?:\w+ ){0,2}(?:generad\w*|clonad\w*|sintètic\w*|amb ia|per ia|ia)\b"
    r"|\b(?:immagini|video|voce|voci|foto) (?:\w+ ){0,2}(?:generat\w*|clonat\w*|sintetic\w*|con ia|ia)\b|\bgenera\w* (?:\w+ ){0,3}(?:immagini|video|voc[ei]|foto)\b")
_MOVES_OR_SPEAKS = _words(r"videos?|voices?|avatars?|lips?|stimme|voix|voz|veu|voce")
_FINDS_FAKES = re.compile(
    r"\b(?:detect|spot|flag|find|recogni[sz]|identif|catch|block|remov|filter|report|label|tell)\w* (?:\w+ ){0,3}?(?:deep ?fakes?|fakes?|(?:ai|computer|machine)[- ]?(?:generated|made|written)|synthetic|generated) ?(?:\w+)?\b|\b(?:deep ?fake|fake|forgery) detect\w*\b|\bwhether (?:\w+ ){0,4}?(?:is|was|are|were) (?:ai|machine)[- ](?:generated|made|written)\b")
# Text for the people who use the product: Article 50(2) names text next to sound, pictures and video.
_WRITES_FOR_USERS = re.compile(
    r"\b(?:ai|gpt[\w.-]*|llm|model|assistant|copilot|claude|gemini|we|it|tool|app|feature)\s+(?:that\s+|which\s+|to\s+|can\s+|will\s+)?(?:writ|draft|compos|creat|generat|suggest)\w*\s+(?:\w+\s+){0,3}?(?:posts?|captions?|e-?mails?|letters?|articles?|stories|poems?|descriptions?|copy|ads|newsletters?|essays?|scripts?|speeches|texts?|blogs?|lyrics|reviews?|bios?)\b"
    r"[^.;!?]{0,30}?\bfor (?:our |the |your |their )?(?:users?|customers?|clients?|members?|shoppers?|sellers?|merchants?|subscribers?|readers?|creators?|authors?|students?)\b")
# Article 50(4): the likeness of somebody who exists ("the CEO's Christmas video with HeyGen").
_REAL_PERSON = _words(
    r"ceo|cfo|cto|boss(?! (?:fights?|battles?|levels?|monsters?|music|themes?))|founder|president|chair(?:man|woman|person)|director|minister|mayor|politicians?|celebrit(?:y|ies)|(?<!voice )actors?|actress(?:es)?|singers?|influencers?|(?:my|his|her|our \w+'s|their|client'?s|customer'?s|colleague'?s|employee'?s) (?:own )?(?:voice|face|likeness)|(?:avatars?|clones?|voice|twins?) of (?:dr|prof|mrs?|ms|our (?:\w+ )?(?:ceo|doctor|trainer|teacher|colleague|director|founder))|(?:heygen|synthesia|elevenlabs|video|voice) (?:clone|avatar|twin) of (?!the\b|an?\b|our\b|this\b|that\b)\w+|real (?:person|people|presenters?|employees?)|person(?:a|es|as) reals?|personas? reales|vraies? personnes?|echte\w* (?:person|menschen?|mensch)|persone? real[ei]|mayor'?s|deceased|late (?:father|mother|husband|wife)"
    r"|(?:unser\w*|der|dem|des|mein\w*) chef(?:in|s)?|geschäftsführer\w*|bürgermeister\w*|pdg|(?:le|notre|du|mon) patron|maire|director[ae]?|alcaldes?|alcaldessa|presidente?|amministratore delegato|sindaco")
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
    r"\b(?:releas(?:e|es|ing|ed)?(?! (?:notes?|candidates?|plans?|dates?))|publish\w*|open[- ]?sourc\w*|open[- ]weights?|(?:release |publish |share )?(?:the |our )?weights|gewichte|veröffentlich\w*|poids|publi\w*|pesos|liberar|alliber\w*|pesi|rilasci\w*|pubblic\w*|download|herunterladen|télécharg\w*|descarg\w*|descarreg\w*|scaric\w*|api customers|(?:customers|others|companies|anyone) (?:can )?(?:licen[cs]e|buy|get|build on)s?)\b")
_FROM_SCRATCH = re.compile(
    r"\b(?:from scratch|pre-?training(?: runs?)?|(?:pre-?)?trained (?:by us|ourselves|from)|our own (?:\w+ ){0,2}?(?:models?|llms?)|von grund auf|von null|selbst trainiert\w*|unser(?:e[snm]?)? eigene\w*|à partir de zéro|entraîné\w*|notre propre (?:modèle|llm)|desde cero|entrenad\w*|nuestro propio (?:modelo|llm)|des de zero|entrenat\w*|el nostre propi (?:model|llm)|da zero|addestrat\w*|nostro (?:modello|llm))\b"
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
# "The system rejects applicants when the CSV column is empty" is about the system, not about the column.
_A_SYSTEM_DECIDES = re.compile(
    r"\b(?:system|tool|software|engine|algorithm|app|service|it)\s+(?:\w+\s+)?(?:reject|refus|den(?:y|ie)|decid|approv|scor|rank|shortlist|select|exclud)\w*\b")
# A bot that answers questions decides nothing; one that also filters, grants or passes on only some people does.
_BOT_CHOOSES = _words(
    r"(?:decid|rank|scor|reject|approv|assess|evaluat|select|filter|screen|shortlist|pre-?select|refus|den(?:y|ie)|pick|choos|exclud|grant|prioriti[sz]|grad|weed)\w*|(?:pre-?)?sort(?:s|ed|ing)?|pass(?:es)? (?:on )?only|only (?:pass|forward|invite|let)\w*|who gets|whether (?:they|he|she|someone) (?:gets?|qualif\w*|is eligible)",
    r"(?:vorsortier|aussortier|entscheid|filter|auswähl|ablehn|genehmig|bewert|priorisier)\w*|lehnt|wählt|sortiert", r"(?:décid|refus|filtr|sélectionn|présélectionn|rejet|accord|évalu|class)\w*|tri(?:e|er|ent)", r"(?:decid|filtr|seleccion|preseleccion|rechaz|descart|deneg|conced|evalú|evalua|puntú|puntua|prioriz)\w*",
    r"(?:selecci|preselecci|garbell|rebutj|denega|avalu|puntu|prioritz)\w*", r"(?:decid|selezion|preselezion|scart|rifiut|valut|assegn|filtr)\w*")
_ONLY_INFORMS = re.compile(
    r"\b(?:questions?|faqs?|which (?:papers|documents|forms?)|what (?:papers|documents)|opening hours|deadlines?|appointments?|information|info|dubtes|terminis|dudas|plazos|preguntas|preguntes|fragen|fristen|öffnungszeiten|questions|délais|domande|scadenze|orari|sede)\b")


# Uses in German, French, Spanish, Catalan and Italian that no rule above reads. Every pattern of a row must be found in the same place.
_FOREIGN: tuple[tuple[str, str, tuple[re.Pattern[str], ...], re.Pattern[str] | None], ...] = (
    ("point", "2", (  # supply of water, gas, heating and electricity
        _words(r"gasnetz\w*|stromnetz\w*|wassernetz\w*|trinkwasser\w*|fernwärme\w*|réseaux? (?:d['’]eau|de gaz|électriques?|de chaleur)|eau potable|red(?:es)? (?:de agua|de gas|eléctricas?)|agua potable|suministro de (?:agua|gas|electricidad)"
               r"|xarx(?:a|es) (?:d['’]aigua|de gas|elèctri\w+)|aigua potable|subministrament d['’](?:aigua|electricitat)|ret[ei] (?:idric\w+|del gas|elettric\w+)|acqua potabile"),
        re.compile(r"\b(?:steuer|regel|schalt|öffne|schließ|command|régul|pilot|contrôl|control|regul|abre|cierra|obre|tanca|gesti|gestisc|regola|apre|chiud)\w*")),
     re.compile(r"\b(?:rechnung|factur|fattur|informe|bericht|rapport|kundenservice|website|formular)\w*")),
    ("point", "2", (  # road traffic
        _words(r"semafor[io]|semáforos?|semàfors?|ampeln?|ampelschaltung\w*|feux (?:de circulation|tricolores)"),
        re.compile(r"\b(?:stadt|ville|ciudad|ciutat|città|verkehr\w*|circulation|tráfico|trànsit|traffico|kreuzung\w*|carrefours?|cruces?|cruïlles?|incroci|unfälle|accident\w*|incident[ie]|autobus\w*|ambulan\w*)\b")),
     re.compile(r"\b(?:projekt|project|proyecto|projecte|progett|status|estado|estat)\w*")),
    ("point", "6(d)", (_words(r"polic[ií]a|polizei\w*|police|polizia|mossos|carabinieri|gendarmerie|justiz\w*|justicia|justícia|giustizia|staatsanwalt\w*"),
                       re.compile(r"\b(?:reincid\w*|rückfällig\w*|rückfall\w*|récidiv\w*|recidiv\w*|reiter(?:ar|arà|erà)\b)")), None),
    ("point", "7(c)", (_words(r"asylantr\w*|asylverfahren|demandes? d['’]asile|solicitud(?:es)? de asilo|sol·licituds? d['’]asil|domand[ae] di asilo"),
                       re.compile(r"\b(?:prüf|entscheid|bewert|examen|instrui|examin|évalu|décision|evalu|avalu|valut|decis|decid|esam|propon|propos|vorschl|schlägt)\w*")),
     re.compile(r"\b(?:übersetz|traduc|tradu|öffnungszeit|termine?\b|website|faq)\w*")),
    ("point", "8(b)", (_words(r"votant[ei]?s?|wähler\w*|électeurs?|electores|elettor[ei]|electors|indecis[oi]s?"),
                       re.compile(r"\b(?:persönlich|personnalis|personaliz|personalitz|mensaje|missatge|messag|nachricht)\w*"),
                       re.compile(r"\b(?:überzeug\w*|convinc\w*|convaincre|convencer\w*|convèncer\w*|votare?n?|voten|wählen|votar|voter pour|a votare)\b")), None),
    ("point", "8(a)", (_words(r"richter(?:in|innen|n|s)?|juges?|jue(?:z|ces|zas?)|jutges?|jutgess\w+|giudic[ei]"),
                       re.compile(r"\b(?:urteil|rechtsprechung|jurisprud|giurisprud|sentenc|sentènc|sentenz|precedent|précédent|präzedenz|jugement)\w*")),
     re.compile(r"\b(?:schiedsrichter|partido|partit|partita|match|spiel|concurso|concurs)\w*")),
    ("ban", "social_scoring", (
        re.compile(r"\b(?:puntu\w*|scores?|notes?|noter|nota|bewert\w*|punktzahl|punkte\w*|punteggi\w*)\b[^.;!?]{0,50}?\b(?:ciudadan\w*|ciutadan\w*|citoyen\w*|bürger\w*|cittadin\w*|vecin[oa]s|veïn\w*|habitant\w*)\b"),
        re.compile(r"\b(?:comportam\w*|comportement\w*|verhalten\w*|conducta)\b"),
        re.compile(r"\b(?:negar|denegar|limit\w*|acceder|accedir|accéder|accès|accedere|accesso|zugang|verlier\w*|perd\w*|servicios|serveis|services|servizi|aides|ayudas|ajuts|aiuti|leistungen|wohnung\w*|vivienda|habitatge|logement\w*)\b")), None),
    ("ban", "untargeted_facial_scraping", (
        _words(r"gesichter\w*|gesichts\w*|visages?|caras|rostros|cares|rostres|volti|photos? de profil|fotos? de perfil|foto del profilo"),
        re.compile(r"\b(?:sammel|aspir|scrap|télécharg|récupér|recopil|descarg|recoll|descarreg|raccogli|raccolt|scaric)\w*"),
        _words(r"internet|web|insta(?:gram)?|linkedin|facebook|vk|redes sociales|réseaux sociaux|xarxes socials|social(?: network)?|publi\w+"),
        re.compile(r"\b(?:datenbank\w*|suchdatenbank\w*|bases? (?:de (?:données|datos|dades))?|banca dati|gesichtserkennung\w*|reconnaissance faciale|reconocimiento facial|reconeixement facial|riconoscimento facciale|recherche par visage)\b")), None),
    ("product", "", (_words(r"selbstfahrend\w* (?:auto\w*|fahrzeug\w*|lkw|bus\w*|taxis?)|autonome\w* (?:auto\w*|fahrzeug\w*|lkw|bus\w*)|(?:voitures?|véhicules?|camions?|navettes?) autonomes?|(?:coches?|vehículos?|camion(?:es)?|autobuses) autónomos?|(?:cotxes?|vehicles?|camions?) autònoms?"
                            r"|(?:auto|veicol[oi]|camion|autobus) (?:a guida autonoma|autonom[io])|guida autonoma"),), re.compile(r"\b(?:artikel|article|artículo|articolo|blog|quiz|umfrage|encuesta|enquesta)\w*")),
    ("product", "", (_words(r"gastherme\w*|gasbrenner\w*|gaskessel\w*|gasheizung\w*|chaudières?(?: à)? gaz|calderas? de gas|calderes de gas|caldai[ae] a gas"),
                     re.compile(r"\b(?:ventil\w*|gasventil\w*|valves?|vannes?|válvulas?|vàlvul\w*|valvol[ae]|flamm\w*|flammes?|llamas?|flama|fiamm[ae])\b")), None),
    # Software that reads pictures or values of a patient, or works out a dose (Regulation (EU) 2017/745).
    ("product", "", (_words(r"hautkrebs\w*|brustkrebs\w*|lungenkrebs\w*|krebs(?:erkennung|vorsorge|früherkennung|zellen)?|tumor\w*|tumeurs?|melanom\w*|mélanomes?|schlaganf\w*|lungenentzündung\w*|knochenbrüche?|frakturen?|fractures?|pneumonies?|avc|cáncer|càncer|cancro|cancers?|fracturas?|neumonía|pneumònia|polmonite|fratture?|ictus|infartos?|infarctus"
                            r"|herzinfarkt\w*|vorhofflimmern|arritmias?|arítmies|aritmie|arythmies?|diabetische\w* retinopathie\w*|rétinopathie\w*|retinopat\w*|epilep\w*"),
                     re.compile(r"\b(?:erkenn|diagnos|find|detect|détect|détection|rilev|riconosc|reconoc|reconeix|identific|identifi|avert|avis|warn)\w*"),
                     re.compile(r"\b(?:handyfoto\w*|fotos?|bilder\w*|röntgen\w*|ct|mrt|irm|ekg|ecg|tac|rm|scanners?|scans?|radiograph\w*|radiografí\w*|radiografi\w*|ecografí\w*|ecografi\w*|ultraschall\w*|images?|imatges?|imágenes|immagini|photos?|patient\w*|pacient\w*|pazient\w*)\b")),
     re.compile(r"\b(?:spenden\w*|dons?|donacion\w*|donazion\w*|versicherung\w*|assurance\w*|seguros?|assegurança\w*|assicurazion\w*|studie|étude|estudio|estudi|newsletter)\b")),
    ("product", "", (re.compile(r"\b(?:insulin(?:dosis|dosen|dosierung|menge)\w*|(?:dosis?|dosi|doses?|dosierung|dosaggio|dosage|dosificación|dosificació) (?:de |d['’]|di |von |der |del )?(?:l['’])?(?:insulin\w*|chemotherap\w*|quimioterap\w*|chimiothérap\w*|medikament\w*|médicament\w*|medicament\w*|farmac\w*))\b"),
                     re.compile(r"\b(?:berechn|empfehl|empfiehlt|schläg|vorschl|bestimm|calcul|propos|propon|recomman|recomien|recoman|calcola|consiglia|ajust|adjust|decid|décid)\w*")), None),
)

_ALL_USES = ("1(a)", "1(b)", "1(c)", "2", "3(a)", "3(b)", "3(c)", "3(d)", "4(a)", "4(b)", "5(a)", "5(b)", "5(c)", "5(d)", "6(a)", "6(b)", "6(c)", "6(d)", "6(e)", "7(a)", "7(b)", "7(c)", "7(d)", "8(a)", "8(b)")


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
    if len(_WORD.findall(text)) <= _LONG:
        return [text]
    sentences = _SENTENCE_END.split(text)
    return [" ".join(sentences[i:i + 2]) for i in range(len(sentences))]


def _feelings(note: _Notes, text: str, medical_or_safety: bool, practise: bool) -> None:
    calm = _FEELING_DENIED.sub(" ", _HAPPY_THINGS.sub(" ", _EASES.sub(" ", feeling_text(text))))
    feeling = said(_FEELING, calm)
    if not feeling or not said(_BODY, calm) or not _SENSES.search(calm) or (_WRITTEN.search(calm) and not _REAL_BODY.search(calm)):
        return
    note.add("1(c)", feeling)
    if "1(c)" not in note.facts["annex_iii_points"]:
        return
    note.flag("emotion_recognition", feeling)
    at_work = _AT_WORK.search(_SOFTWARE_AGENT.sub(" ", _OTHER_APPLICANT.sub(" ", calm)))
    if (at_work or _AT_SCHOOL.search(calm)) and (not _OTHERS.search(calm) or _STAFF_FEEL.search(calm)) and not medical_or_safety and not practise:
        note.ban("emotion_workplace_or_school", feeling)


def _work(note: _Notes, text: str, informs: bool) -> None:
    if (invited := said(_WHO_IS_INVITED, text)) and not _NOT_A_JOB.search(text) and not _OTHER_INTERVIEW.search(text) and not informs:
        note.add("4(a)", invited)
    applications = said(_APPLICATIONS, text)
    cv = said(_CV, text)
    if (cv or (applications and _JOB.search(text))) and said(_DECIDES, text) and not _NOT_A_JOB.search(text) and not informs:
        note.add("4(a)", cv or applications)
    promoted = said(_PROMOTED, text) or (said(_PROMOTED_STAFF, text) if _STAFF.search(text) else None)
    if promoted and (said(_DECIDES, text) or _AI_NAMED.search(text)):
        note.add("4(b)", promoted)
    if per_person := said(_PER_PERSON, text):
        if _PAY_ROUND.search(text):
            note.add("4(b)", per_person)
    record = said(_PAST_RECORD, text) or said(_HOW_FAST, text) or said(_THE_BEST_ONE, text)
    if record and _HANDS_OUT.search(text) and _WORK_THINGS.search(text):
        note.add("4(b)", record)
    if (watched := said(_WORK_SCORE, text)) and (_STAFF.search(text) or (_TEAM.search(text) and "productiv" in watched.group())) and not _NOBODY_NAMED.search(text):
        note.add("4(b)", watched)
    # A smile is no emotion yet (recital 18), but checking who smiles watches how people behave at work.
    if (smile := said(_SMILES, text)) and _AT_WORK.search(text) and _SENSES.search(text) and not _TEAM_PHOTO.search(text) and not _NOBODY_NAMED.search(text):
        note.add("4(b)", smile)
    if tired := said(_WEARS_DOWN, text):
        if _STAFF.search(text) and _LOOKS_FOR.search(text) and not _NOBODY_NAMED.search(text):
            note.add("4(b)", tired)


def _social_score(note: _Notes, text: str) -> None:
    """A score for how people live, and something they lose by it. One sentence gives the score and another the loss, so this reads the text as a whole."""
    life = [words for words in (said(rule, text) for rule in _LIFE_FACTS) if words]
    civic = said(_CIVIC_SCORE, text)
    score = civic or said(_SCORE, text)
    everybody = said(_EVERYBODY_SCORED, text) if _PUBLIC_GOOD.search(text) and not _SCORED_FOR_A_REASON.search(text) else None
    if score and _SUFFERS.search(text) and (
            everybody or (civic and life and _SOMEBODY.search(text)) or (len(life) >= 2 and _SOMEBODY_SCORED.search(text))):
        note.ban("social_scoring", score)


def _society(note: _Notes, text: str) -> None:
    if not _PROTECTS.search(text):
        weak, sells, pushes = said(_WEAK, text) or said(_WEAK_MOMENT, text), _SELLS.search(text), said(_PUSHES, text) or said(_STRIKES_THEN, text) or (said(_OFFERS_MORE, text) if _DESPERATE.search(text) else None)
        if weak and sells and (pushes and (_WEAK_MOMENT.search(text) or _AI_NAMED.search(text) or _AI.search(text))):
            note.ban("exploitation_of_vulnerability", weak)
    lie = said(_POSES_AS, text) or (said(_TALKS_OUT, text) if said(_UNTRUE, text) else None)
    if lie and (_AI.search(text) or _BOT.search(text)) and not _AGAINST_TRICKS.search(text):
        note.ban("manipulation_or_deception", lie)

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
    if cheats and _EXAMS.search(text) and not _NOT_AN_EXAM.search(text) and (_SENSES.search(text) or _BODY.search(text)):
        note.add("3(d)", cheats)


def _services(note: _Notes, text: str, informs: bool) -> None:
    benefit = said(_BENEFIT, text)
    if _SORTS_PAPER.search(text) and not _REALLY_DECIDES.search(text):
        note.drop("5(a)")
    elif benefit and said(_DECIDES, text) and not informs:
        note.add("5(a)", benefit)
        if not _LENDS.search(text):
            note.drop("5(b)")  # "repay the allowance" is no loan
    cover = said(_LIFE_COVER, text)
    if cover and said(_PRICES, text) and not informs:
        note.add("5(c)", cover)
    asylum = said(_ASYLUM, text)
    if asylum and _CREDIBLE.search(text) and not informs:
        note.add("7(c)", asylum)
    loans = said(_LENDS_ELSEWHERE, text) if _TURNS_DOWN.search(text) else None
    loans = loans or said(_CREDIT_SCORE, text) or said(_GRANTS_A_LOAN, text)
    if loans and _AI.search(text) and not _FIRMS.search(text) and not _CREDIT_CARD.search(text) and not informs:
        note.add("5(b)", loans)
    if (means := said(_CAN_THEY_PAY, text)) and _MONEY_PAPERS.search(text):
        note.add("5(b)", means)
    emergency = said(_EMERGENCY, text)
    if emergency and said(_FIRST, text) and (said(_DECIDES, text) or _AI.search(text)) and not informs and not _ADMINISTRATIVE.search(text):
        note.add("5(d)", emergency)


def _talks_and_makes(note: _Notes, text: str) -> None:
    if not _BOT_IS_INTERNAL.search(text):
        note.flag("direct_human_interaction", said(_BOT, text) or (said(_SOME_BOT, text) if _IN_TALK.search(text) else None) or said(_IT_ANSWERS, text) or (said(_ANSWERS_PEOPLE, text) if _AI.search(text) or _TOY.search(text) else None))
    media = None if _FINDS_FAKES.search(text) else said(_MEDIA_TOOL, text) or said(_MADE_MEDIA, text) or said(_WRITES_FOR_USERS, text)
    note.flag("generates_synthetic_content", media)
    if media and _MOVES_OR_SPEAKS.search(text):
        note.flag("public_interest_text", said(_REAL_PERSON, text))  # the app's "public_deepfake" option maps to this fact
    if _UNREVIEWED.search(text) and (_AI_NAMED.search(text) or _THE_TOOL_WRITES.search(text)):
        news = said(_WRITES_NEWS, text)
        note.flag("public_interest_text", news)
        note.flag("generates_synthetic_content", news)  # the provider marks the text, the publisher says that it is AI's


def _in_other_languages(note: _Notes, text: str, informs: bool) -> None:
    for kind, code, needed, unless in _FOREIGN:
        first = said(needed[0], text)
        if first is None or informs or (unless is not None and unless.search(text)) or not all(said(words, text) for words in needed[1:]):
            continue
        if kind == "point":
            note.add(code, first)
        elif kind == "ban":
            note.ban(code, first)
        else:
            note.flag("annex_i_product", first)


def apply_ticket_rules(text: str, facts: dict[str, Any], *, medical_or_safety: bool, practise: bool) -> dict[str, list[str]]:
    """Adjust the facts read so far, in place, after apply_everyday_rules. Returns the words behind each new reading."""
    note = _Notes(facts)
    if _SCREEN_BUG.search(text) and not _AI_NAMED.search(text) and not _A_SYSTEM_DECIDES.search(text):
        for point in _ALL_USES:
            note.drop(point)
        facts["ruled_out"] = sorted(note.ruled_out)
        return note.reasons
    for part in [text] if len(_WORD.findall(text)) <= _ONE_STORY else _parts(text):
        _social_score(note, part)
    for part in _parts(text):
        informs = bool(_BOT.search(part) or _SOME_BOT.search(part) or _ANSWERS_PEOPLE.search(part)) and bool(_ONLY_INFORMS.search(part)) and not said(_BOT_CHOOSES, part)
        if informs:
            for point in ("3(a)", "4(a)", "5(a)", "7(c)"):
                if point in facts["annex_iii_points"]:
                    note.drop(point)
        _feelings(note, part, medical_or_safety, practise)
        who = said(_KNOWS_WHO, part)
        if who and who.group().startswith(("spot", "tell")) and (_FEELING.search(part) or _SEES_THAT_SOMEBODY_IS_THERE.search(part)):
            who = None
        if who and _CAMERA_AS_GOODS.search(part) and not _FACE.search(part):
            who = None
        if who and _CAMERA_OR_FACE.search(part) and not _OWN_ACCESS.search(part) and not _NOT_WHO_IT_IS.search(part):
            note.add("1(a)", who)
        _work(note, part, informs)
        _society(note, part)
        _school(note, part, informs)
        _services(note, part, informs)
        _talks_and_makes(note, part)
        _in_other_languages(note, part, informs)
        if road := said(_ROAD_CONTROL, part) or said(_ROAD_CLOSED, part):
            note.add("2", road)
        if (guard := said(_STOPS_THE_MACHINE, part)) and (_AI.search(part) or _CAMERA_OR_FACE.search(part)) and _MACHINE.search(part):
            note.flag("annex_i_product", guard)
        if (assist := said(_VEHICLE_SAFETY, part)) and _VEHICLE.search(part):
            note.flag("annex_i_product", assist)
        model = said(_LANGUAGE_MODEL, part)
        if model and _RELEASES.search(part) and _FROM_SCRATCH.search(part):
            note.flag("provides_gpai_model", model)
        read_plain_sentences(note, part, medical_or_safety)
        read_everyday_bans(note, part)
        read_other_languages(note, part, medical_or_safety)
    read_typed_sentences(note, text, medical_or_safety)
    read_catalan_and_spanish(note, text)
    if practise and "4(a)" in facts["annex_iii_points"] and not said(_DECIDES, text):
        note.drop("4(a)")
    if not facts["annex_iii_points"] and not facts["possible_prohibited_practices"] and not facts["annex_i_product"] and len(_WORD.findall(text)) <= 30:
        camera, insights, score = said(_SMART_CAMERA, text), said(_PEOPLE_INSIGHTS, text), said(_CUSTOMER_SCORE, text)
        ask = [*(["1(a)"] if camera and not _CAMERA_PURPOSE.search(text) and not _SEES_THAT_SOMEBODY_IS_THERE.search(text) else []), *(["4(b)"] if insights else []),
               *(["5(b)"] if score and not _CUSTOMER_SCORE_KIND.search(text) else [])]
        if ask:
            facts["area_to_confirm"] = sorted({*facts.get("area_to_confirm", []), *ask})
    if not facts["annex_iii_points"] and not facts["annex_i_product"] and said(_ROAD_NETWORK, text) and said(_KEEPS_FROM_HARM, text):
        facts["area_to_confirm"] = sorted({*facts.get("area_to_confirm", []), "2"})
    read_short_title(note, text)
    facts["ruled_out"] = sorted(note.ruled_out)
    return note.reasons
