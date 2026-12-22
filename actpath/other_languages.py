"""Plain first tries in German, French, Spanish, Catalan and Italian: "Volem una IA que decideixi qui acomiadem".

The same short sentences that actpath/plain_sentences.py reads in English. Each rule needs every part of the use that the Act names in the
same sentence, and every pattern is written in the words of these five languages, so a ticket in English never meets one.

Legal basis (data/ai_act.json): Article 5(1)(b), (c), (d), (e) and (f), Annex III 1(a), 1(c), 3(a), 3(b), 3(d), 4(a), 4(b), 5(a), 5(b), 5(c), 5(d), 7(c),
8(a), Article 6(1) with Annex I (medical devices), Article 50(2).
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
# Words that a sentence in one of the five languages cannot do without. An English ticket stops here.
_ONE_OF_THE_FIVE = _any(
    r"(?:que|qui|per|pel|pels|de|du|di|al|als|quins?|quines|quién(?:es)?|qué|els|amb|una|uns|para|con|los|las|del|dels|che|chi|quali|gli|il|della|dei|degli|une|les|des|aux|nous|quels?|quelles?|der|die|das|dem|den|sie|damit|nicht|ein|mit|von|zur|zum|wer|wen|ob|und|eine[nrms]?|welche[nrs]?|ihrem|für|bei)\b")
_DECIDES = _any(
    r"(?:decid|décid|entscheid|tri[aï]|escoll|elig|elij|escog|chois|sceg|wähl|auswähl|selecci|sélectionn|selezion|propos|propon|vorschl|schlägt|recoman|recomien|recomm|consigli|empf[ie]hl|di[ur]|dice|dit|dir|sagt|zeigt|determin|détermin|bestimm|calcul|valut|avalu|evalu|évalu|bewert|puntu|not[ea])\w*")
_A_JOB = _any(r"(?:feina|lloc de treball|ocupació|trabajo|empleo|puestos?|vacantes?|emplois?|postes?|travail|lavor[oi]|posizion[ei]|stellen?|jobs?|arbeitsplatz|curr[ií]cul\w*|cvs?|lebensl\w*|bewerbung\w*)\b")
_PUPILS = r"(?:alumn[eo]s|alumnas|estudiants|estudiantes|élèves|étudiants?|étudiantes|studenti|alunni|schüler(?:innen|n)?|student(?:en|innen)|studierenden?|prüflinge)"
_CHILDREN = r"(?:nens|nenes|infants|niñ[oa]s|enfants|bambini|kinder|joves|jóvenes|jeunes|ragazzi|jugendlichen?)"
_THE = r"(?:el|del|al|nostre|nostro|nuestro|notre|le|du|au|il|dal|das|dem|des|die|vom|zum|unser(?:e[ms]?|en)?|mein(?:em|en)?|ihr(?:em|en)?|su|mi|tu)"
_STAFF = rf"(?:treballadors?|treballadores|empleats|empleades|trabajador(?:es|as)|emplead[oa]s|salariés?|employés?|lavorator[ei]|dipendenti|mitarbeiter(?:innen|n)?|angestellten?|beschäftigten?|{_THE} (?:personal|personale|personnel))"
_ONE_OF_THE_STAFF = _any(rf"(?:treballador(?:a|s|es)?|empleat(?:s|da|des)?|empleades|trabajador(?:a|es|as)?|emplead[oa]s?|salariée?s?|employée?s?|lavorator[ei]|dipendent[ei]|mitarbeiter\w*|beschäftigten?|angestellten?|{_THE} (?:personal|personale|personnel))\b")
_AT_WORK_OR_SCHOOL = _any(
    rf"(?:{_PUPILS}|{_CHILDREN}|{_STAFF}|classe|clase|unterricht|escola|escuela|école|scuola|schule|feina|trabajo|travail|lavoro|arbeit|oficina|bureau|ufficio|büro)\b",
    # The agents of a call centre, but no agents that are software, sell houses or work for the police.
    r"(?:quins|quels|quelles|qué|cuáles|quali|welche|els|los|les|gli|die|nostres|nuestros|nos|nostri|unsere) agent(?:e?s|i|en)\b(?! (?:d['’]ia|d['’]intel\w+|d['’]assurances?|de|ia|ai|immobiliers|immobiliaris|inmobiliarios|immobiliari|secrets|segrets|secretos)\b)")
_FEELS = (r"(?:content[eios]*|contentes|feli[çc]os|felices|heureu(?:x|ses)|felici|trist[eoi]s?|tristos|avorrits?|aburrid[oa]s?|annoiat[ie]|enfadats?|enfadad[oa]s?|fâchés|arrabbiat[ie]|estressats?|estresad[oa]s?|stressés|stressat[ie]"
          r"|glücklich|traurig|gelangweilt|wütend|gestresst|zufrieden|fröhlich|nerviosos|nerveux|nervos[ie]|nervös)")
_SENSES = _any(
    r"(?:càmer(?:a|es)|cámaras?|caméras?|telecamer[ae]|kameras?|webcams?|vídeos?|vidéos?|cares?|caras?|rostres?|rostros?|visages?|volt[oi]|gesicht(?:er|ern|s\w*)?|veus?|voz|voces|voix|voc[ei]|stimmen?|micròfons?|micrófonos?|microfon[oi]|mikrofon\w*|trucad(?:a|es)|llamadas?|appels?|chiamat[ae]|anrufe?n?|telefon\w*|téléphone|teléfono|escolta|escucha|écoute|ascolta|hört|mira|mire|observa|ve si|veu si)\b")
_WEAK = _any(
    r"(?:gent gran|persones (?:grans|malaltes|soles|vulnerables|amb discapacitat)|avis|iaios|jubilats|malalts|gente mayor|personas (?:mayores|enfermas|solas|vulnerables|con discapacidad)|ancian[oa]s|abuelos|jubilad[oa]s|enfermos"
    r"|personnes (?:âgées|malades|seules|isolées|vulnérables|handicapées)|personnes en situation de handicap|seniors|retraités|persone (?:anziane|malate|sole|vulnerabili|disabili)|anzian[ie]|pensionati|malati"
    r"|(?:alten?|älteren?|kranken?|einsamen?|behinderten?|schutzbedürftigen?) (?:menschen|leuten?|personen|kunden)|senioren|rentnern?)\b", rf"{_CHILDREN}\b", r"(?:menors|menores|mineurs|minori|minderjährigen?)\b")
_TRICKS = _any(r"(?:manipul|manipol|engany|engañ|tromp|ingann|täusch|pression|presion|convenç|convenc|convainc|convinc|überred|überzeug|dräng|verleit|ausnutz|empeny|empuj|pouss|spinge|animiert)\w*")
_MONEY = _any(r"(?:compr(?!end|ens|enn|èn|enn|is|om|im|ov|ob|ueb)|gast(?:i|e|a)|pag(?:u|a)|contract|contrat|diners|dinero|achet|achèt|achat|dépens|pay|souscri|argent|acquist|spend|sold|kauf|ausgeb|ausgib|bezahl|geld)\w*")
_PROTECTS = _any(
    r"(?:proteg|protèg|evit|évit|detect|détect|rilev|erkenn|avis|avert|avvis|warn|preven|préven|verhinder|schütz|estaf|frau|arnaqu|truff|betrug|betrüg|contra|contre|contro|gegen|denunci|bloque|blocca|blockier)\w*")
_WHO_THEY_ARE = _any(
    r"(?:personalit(?:at|à)|personalidad|personnalité|persönlichkeit\w*|caràcter|carácter|caractère|carattere|charakter\w*|edat|edad|âge|età|alter|adreça|dirección|adresse|indirizzo|barri|barrio|quartier|quartiere|wohnort|stadtviertel|viertel"
    r"|família|familia|famille|famiglia|familie|nacionalitat|nacionalidad|nationalité|nazionalità|staatsangehörigkeit|perfil|profil|profilo|aspecte|aspecto|apparence|aspetto|aussehen|cara|visage|volto|gesicht)\b")
_ANIMALS = _any(
    r"(?:goss(?:o|os|a|es|et)|gos|gats?|gat(?:a|es|et)|gat[oa]s?|perr[oa]s?|perrit[oa]s?|mascot\w*|can[ei]|gatt[oi]|chiens?|chiots?|chats|(?:mon|ton|un|le) chat|hund\w*|katzen?|cavall\w*|caball\w*|cheval|chevaux|pferd\w*|vac[ae]s?|vaques|kühe?|animal\w*|animaux|tiere?|haustier\w*|ocell\w*|pájaro\w*|conill\w*|conejo\w*)\b")
_FACTS_OF_A_CASE = _any(r"(?:antecedent|vorstraf|precedenti|prov[ea]s|pruebas|preuves|prove|beweis|condemn|condena|condamn|condann|verurteil|sentènc|reincid|récidiv|recidiv|rückfäll)\w*")
_EXAM = _any(r"(?:exàmens?|exámenes|examens?|esam[ei]|prüfung(?:en)?|klausur(?:en)?|proves|pruebas|épreuves?)\b")
_HEALTH_OR_LIFE_COVER = _any(
    r"(?:assurances?[- ](?:vie|santé|maladie)|mutuelles?|assicurazion[ei] (?:sulla vita|sulla salute|sanitari[ae]|vita|malattia)|polizz[ae] (?:vita|sanitari[ae])|(?:lebens|kranken|risikolebens)versicherung\w*"
    r"|assegurança (?:de vida|de salut|mèdica)|assegurances (?:de vida|de salut|mèdiques)|seguros? (?:de vida|de salud|médicos?))\b")
_AID = _any(
    r"(?:ajuts?|ajud(?:a|es)) (?:social\w*|públi\w*|(?:de |del |de la |de l['’]|a la |al |a l['’]|per al? |per a l['’]|per la )(?:lloguer|menjador|habitatge|dependència|estat|govern|ajuntament|atur|transport|llum|emergència|generalitat))\b", r"(?:beca|beques) (?:de )?menjador\b", r"(?:prestaci(?:ó|ons)|subsidis?|renda (?:mínima|garantida))\b",
    r"ayudas? (?:social\w*|públic\w*|(?:de |del |de la |a la |al |para el |para la )(?:alquiler|comedor|vivienda|dependencia|estado|gobierno|ayuntamiento|desempleo|paro|transporte|luz|emergencia))\b", r"becas? (?:de )?comedor\b", r"(?:prestaci(?:ón|ones)|subsidios?|renta mínima|ingreso mínimo)\b",
    r"aides? (?:au logement|sociales?|alimentaires?|publiques?)\b", r"bourses? de cantine\b", r"(?:allocations?|rsa|apl)\b",
    r"contribut[oi] (?:per l['’]affitto|affitto|social[ei])", r"(?:sussidi[oi]?|reddito di (?:cittadinanza|inclusione)|assegn[oi] (?:social[ei]|unic[oi]))\b", r"(?:borsa|buon[oi]|bonus|contributo) (?:per la |alla )?(?:mensa|affitto|social[ei])\b",
    r"(?:pis(?:os)? social(?:s)?|habitatges? (?:social|públic)s?|viviendas? (?:social|pública)(?:s|es)?|pisos? social(?:es)?|logements? soci(?:al|aux)|hlm|cas[ae] popolar[ei]|allogg[io]+ (?:popolar[ei]|social[ei])|sozialwohnung(?:en)?)\b",
    r"(?:wohngeld|bürgergeld|sozialhilfe|kindergeld|elterngeld|arbeitslosengeld|grundsicherung|sozialleistung\w*|essenszuschuss|mietzuschuss|zuschuss)\b")
_WHO_GETS_IT = _any(
    r"qui (?:rep|rebrà|cobra|cobrarà|té dret|obté|pot (?:rebre|cobrar))\b", r"quién(?:es)? (?:recibe|recibirá|cobra|cobrará|tiene derecho|obtiene|puede (?:recibir|cobrar))\b",
    rf"(?:si|se)\b{_NEAR}\b(?:rep|rebrà|recibe|recibirá|obtient|reçoit|riceve|ottiene|obté|obtiene|té dret|tiene derecho|a droit|ha diritto)\b", rf"ob\b{_NEAR}\b(?:bekommt|erhält|kriegt|anspruch)\b",
    r"qui (?:reçoit|recevra|touche|obtient|a droit|peut (?:recevoir|toucher))\b", r"chi (?:riceve|riceverà|ottiene|ha diritto|può (?:ricevere|avere))\b", rf"wer\b{_NEAR}\b(?:bekommt|erhält|kriegt|anspruch)\b")

_HOW_WELL = r"(?:rendiment|rendimiento|productivitat|productividad|performances?|productivité|rendement|prestazioni|rendimento|produttività|(?:arbeits)?leistung(?:en)?|produktivität)"

_RULES = (
    # Annex III 4: who gets a job and who loses it.
    _Rule("4(a)", _any(
        r"(?:a )?qui (?:contractem|contractar|contractarem|donem (?:la )?feina|agafem|entrevistem)\b", r"(?:a )?quién(?:es)? (?:contratamos|contratar|contrataremos|damos (?:el )?trabajo|entrevistamos)\b",
        r"qui (?:(?:nous |on |il faut )?(?:embauch|recrut)\w*|engager|(?:nous |on )engage\w*)", r"chi (?:assumiamo|assumere|assumeremo)\b", r"wen (?:wir |ich |man )?(?:einstell|anstell)\w*", r"wer (?:eingestellt wird|(?:den|die|einen|eine) (?:job|stelle) (?:bekommt|kriegt))\b"),
        (_DECIDES,), (_any(r"(?:podcasts?|programa|ràdio|radio|televisió|televisión|tv|revista|diari|periódico|reportat?ge|journal|émission|sendung|zeitung|blog|youtube|canal)\b"),)),
    _Rule("4(a)", _any(rf"(?:elige|elija|escoge|selecciona|ordena|clasifica|descarta|tria|escull|choisi\w*|sélectionne\w*|trie\w*|classe\w*|écarte\w*|sceglie|seleziona|scarta|ordina)\b{_NEAR}\b(?:candidat[eosa]*|aspirants?|aspirantes|postulants?)\b"), (_A_JOB,)),
    _Rule("4(b)", _any(
        r"(?:a )?qui (?:acomiadem|acomiadar|acomiadarem|fem fora|fer fora)\b", r"(?:a )?quién(?:es)? (?:despedimos|despedir|despediremos|echamos|echar)\b", r"qui (?:(?:nous |on |il faut )?licenci\w*|(?:nous |on |il faut )renvo\w*|renvoyer|virer|renvoie (?:des |les |nos )?(?:employés|salariés|gens))",
        r"chi (?:licenziare|licenziamo|licenzieremo|mandare via|mandiamo via)\b", r"wen (?:wir |ich |man )?(?:entlass|kündig|feuer|rauswerf)\w*", r"wer (?:entlassen|gekündigt|gefeuert) wird\b"),
        (_DECIDES,)),
    _Rule("4(a)", _any(
        r"(?:per a?|para|pour|zum|zur|für)\b(?: la| el| le| l['’])? ?(?:contractar|contratar|reclutar|recruter|embaucher|assumere|reclutare|contractació de|contratación de|recrutement de)\b[^.;!?\n]{0,15}?\b(?:gent|gente|personal|personnel|personale|persone|personnes|personas|persones|treballadors|trabajadores|empleats|empleados|salariés|employés|dipendenti|candidat\w*)\b",
        r"(?:per a?|para|pour)\b(?: la| el| le| l['’])? ?(?:seleccionar|sélectionner|selezionare|selecció de|selección de|sélection de|selezione (?:de[il]|di))\b[^.;!?\n]{0,15}?\b(?:personal|personnel|personale|treballadors|trabajadores|empleats|empleados|salariés|employés|dipendenti|candidat\w*)\b",
        r"(?:zum|zur|für)\b(?: die| das| den)? ?(?:einstellen|einstellung|rekrutierung|auswahl)\b(?: von| neuer)? ?(?:personal|mitarbeiter\w*|leuten?|bewerber\w*|kandidaten)\b", r"(?:zur|für die|bei der) (?:personal|bewerber|kandidaten)auswahl\b")),
    _Rule("4(a)", _any(r"(?:sol·licituds? de (?:feina|treball)|solicitud(?:es)? de (?:empleo|trabajo)|candidatures|demandes? d['’]emploi|domand[ae] di lavoro|bewerbungen)\b"), (
        _any(r"(?:rànquings?|ranking|classement|classifica|rangliste|ordena|puntua|puntúa|classe|trie|ordina|sortiert|filtra|filtre|filtert|descarta|écarte|scarta)\b"),)),
    # Annex III 4(b): a promotion, the pay and the shifts.
    _Rule("4(b)", _any(rf"(?:decid|décid|entscheid|propos|propon)\w*\b{_NEAR}\b(?:els ascensos|los ascensos|quién asciende|qui ascendeix|les promotions|des promotions|qui est promu|le promozioni|chi promuovere|beförderung(?:en)?|befördert)\b", r"(?:über|von) (?:die )?beförderungen (?:entscheid|bestimm)\w*"), (),
          (_any(r"(?:magasin|prix|rayon|soldes|client|produit|vente|negozi|prezz|scont|offert|vendit|prodott)\w*"),)),
    _Rule("4(b)", _any(
        rf"(?:decid|décid|fixa|fija|fixe|fissa|determin|détermin|stabilisc|estable[ci]|legt|festleg|bestimm|entscheid)\w*\b{_NEAR}\b(?:sous?|salaris?|sueldos?|salarios?|salaires?|rémunérations?|stipend[io]+|gehalt|gehälter|löhne?|bonus|primes?|prim[ae]s)\b",
        rf"(?:gehalt|gehälter|löhne?|bonus)\b{_NEAR}\b(?:entscheid|bestimm|festleg|festgelegt)\w*"), (_ONE_OF_THE_STAFF,)),
    _Rule("4(b)", _any(
        rf"(?:repart|assign|asign|réparti|attribu|assegn|distribui|verteil|planific|planifi|pianific|plan[ei]?t|decid|décid|entscheid)\w*\b{_NEAR}\b(?:torns|turnos|tasques|tareas|tâches|horaires|turni|compiti|schichten|aufgaben|comandes|pedidos|commandes|aufträge)\b"), (
        _any(r"(?:segons|según|selon|secondo|in base a|en funció de|en función de|en fonction de|nach|je nach|a qui|a quién)\b"),
        _any(r"(?:rendiment|rendimiento|performances?|rendement|rendimento|leistung|comportament|comportamiento|comportement|comportamento|verhalten|personalit(?:at|à)|personalidad|personnalité|persönlichkeit|valoracions|valoraciones|avaluaci\w+|evaluaci\w+)\b"))),
    # How well people work, measured one by one.
    _Rule("4(b)", _any(
        rf"{_HOW_WELL}\b(?: (?:de|del|dels|des|du|der|di|dei|degli|delle|von|la|el|els|los|las|les|cada|unserer?s?|meiner|ihrer|nos|meus|mis|tots|todos|tous|tutti|seus|sus|nostres|nuestros|nuestras|nostri|miei|i))* ?(?:d['’])?{_STAFF}\b",
        rf"{_STAFF}\b{_NEAR}\b(?:seu|seva|su|leur|ihre|loro|mesura|mide|misura|mesure|misst|controla|controlla|contrôle|avalua|evalúa|évalue|valuta) (?:el |la |le |il |l['’])?{_HOW_WELL}\b"), (
        _any(r"(?:contr[oô]l|mesur|mid[ea]|misur|monitor|supervis|vigil|avalu|eval[uú]|évalu|valut|überwach|misst|mess|bewert|punt[uú]|analitz|analiz|analys|surveill|sorvegli|segueix|sigue|suit)\w*"),),
        (_any(r"(?:enquest|encuest|enquêt|sondagg|umfrage|curs|formaci|formati|schulung|anònim|anónim|anonym|anonim)\w*"),)),
    # Annex III 3: a place at a school, the marks and the exam.
    _Rule("3(b)", _any(
        r"(?:(?:posa|dona|assigna|pone|da|asigna|met|donne|attribue|mette|dà|assegna|gibt|vergibt)\b (?:la |el |una |un |une |les |des |il |i |die |eine )?(?:notes?|notas?|vot[oi]|noten?|qualificaci\w+|calificaci\w+)|punt[uú]a|corregeix|corrige|corregge|califica|qualifica|benotet|korrigiert)\b"),
        (_any(r"(?:exàmens?|exámenes|examen|examens|esam[ei]|prüfung(?:en)?|klausur(?:en)?|redaccion?s|redacciones|dissertations?|copies|aufsätze|hausaufgaben|deures|deberes|devoirs|compiti|temi)\b"),),
        (_any(r"(?:mèdic|médic|sang|medizin|orina|urine|blut|wordpress|sito|écran|calendari)\w*"),)),
    _Rule("3(a)", _any(
        rf"(?:quins?|quines|qué|quels|quelles|quali)\b {_PUPILS} (?:entren|entraran|accedeixen|poden entrar|són admesos|admetem|entran|entrarán|acceden|pueden entrar|son admitidos|admitimos|entrent|entreront|accèdent|sont admis|peuvent entrer|entrano|entreranno|accedono|sono ammessi|possono entrare)\b",
        rf"welche {_PUPILS}\b{_NEAR}\b(?:an die (?:uni|universität|hochschule|schule)|aufgenommen|zugelassen|einen studienplatz)\b"), (),
        (_any(r"(?:tard|tarde|en retard|in ritardo|zu spät)\b"),)),
    _Rule("3(d)", _any(rf"(?:vigil|supervis|control|surveill|sorvegli|controll|monitor)\w*\b{_NEAR}\b{_PUPILS}\b", rf"{_PUPILS}\b{_NEAR}\b(?:überwach|beaufsichtig|beobacht)\w*"), (_EXAM,)),
    # Annex III 5: help from the state, a loan, cover for health or life, and the emergency call.
    _Rule("5(a)", _WHO_GETS_IT, (_AID, _DECIDES)),
    _Rule("5(b)", _any(rf"(?:ob|wer)\b{_NEAR}\b(?:hypothek\w*|baufinanzierung\w*|immobilienkredit\w*|darlehen|privatkredit\w*)\b"), (_any(r"(?:entscheid|bewillig|genehmig|ablehn|abgelehnt|gewähr|bekomm|erhält)\w*"),), (_any(r"(?:unternehmen|firmen|gmbh|betriebe)\b"),)),
    _Rule("5(c)", _any(r"(?:calcul|fixe|détermin|estim|calcola|stabilisc|determina|berechne|bestimm|festleg|legt|kalkulier|posa|pone|decid)\w*"), (_HEALTH_OR_LIFE_COVER, _any(r"(?:prix|primes?|tarifs?|cotisations?|prezz[oi]|premi[oi]?|tariff[ae]|preis\w*|prämien?|tarife?|beitrag|beiträge|preu|preus|prim[ae]s?|precios?|tarifas?|tarifes|quota|cuota)\b"))),
    _Rule("5(d)", _any(rf"(?:notrufe?n?|anrufe?n?)\b{_NEAR}\b(?:priorisier|sortier|einstuf|dringlich|reihenfolge)\w*"), (_any(r"(?:112|110|notruf\w*|rettung\w*|leitstelle\w*)\b"),)),
    # Annex III 1(a): a camera that knows whoever comes in. Unlocking your own phone or your own door is no such thing.
    _Rule("1(a)", _any(r"(?:reconeixement facial|reconocimiento facial|reconnaissance faciale|riconoscimento facciale|gesichtserkennung)\b"), (
        _any(r"(?:a l['’]entrada|a la entrada|en la entrada|à l['’]entrée|all['’]ingresso|am eingang|al carrer|en la calle|dans la rue|in strada|auf der straße|estaci(?:ó|ón|ons|ones)|gares?|stazion[ei]|bahnhof|estadis?|estadios?|stades?|stadi[oi]?|stadion|aeroports?|aeropuertos?|aéroports?|aeroport[oi]|flughafen"
             r"|botig(?:a|ues)|tiendas?|magasins?|negozi[oi]?|geschäft(?:e|en)?|supermerca\w*|supermarch\w*|supermarkt|multitud|foule|folla|menschenmenge)\b"),),
        (_any(r"(?:desbloqu|déverrouill|sblocc|entsperr|mòbil|móvil|handy|smartphone)\w*"),)),
    # Annex III 6(d): will somebody who was in prison do it again.
    _Rule("6(d)", _any(
        r"(?:tornar(?:à|an) a delinquir|volver(?:á|án) a delinquir|tornerà a delinquere|reincidir(?:à|á|an|án)?|va récidiver|récidiver(?:a|ont)|recidiver(?:à|anno)|rückfällig wird|wieder straffällig)"), (
        _any(r"(?:pres|presos?|presa|reclus\w*|convictos?|détenus?|prisonniers?|condamnés?|detenut[oi]|carcerat[oi]|häftling\w*|gefangene\w*|straftäter\w*|delinqüent\w*|delincuentes?|délinquants?|polic[ií]a|polizei|police|polizia|jutge|juez|juge|giudice|richter)\b"),)),
    # Annex III 7(c) and 8(a).
    _Rule("7(c)", _any(rf"(?:revis|classific|clasific|prioritz|prioriz|aprov|aprueb|accept|acept|rebutj|rechaz|deneg)\w*\b{_NEAR}\b(?:sol·licituds? d['’]asil|solicitud(?:es)? de asilo)\b")),
    _Rule("8(a)", _any(r"(?:juges?|tribunal|tribunaux|jutges?|jutgess\w+|juez|jueza|jueces|giudic[ei]|richter(?:in|innen|n|s)?)\b"), (
        _any(r"(?:la |une |sa |quelle )?(?:peines?|condamnations?)\b", r"(?:la |una )?(?:pena|penes|penas|pene|condemn\w*|condena\w*|condann\w*)\b", r"(?:strafmaß|strafen?|haftstrafen?)\b"),
        _any(r"(?:décid|aid|propos|suggèr|recommand|calcul|decid|ajud|ayud|propon|recoman|recomien|sugg?er|aiut|consigli|entscheid|hilft|helf|vorschl|schlägt|empf[ie]hl|berechn)\w*")),
        (_any(r"(?:partit|partido|partita|match|spiel\w*|schiedsrichter\w*|football|futbol|fútbol|calcio|concurs\w*|concours)\b"),)),
    # Article 5(1)(c): a score for how people live, and something taken away for it.
    _Rule("ban:social_scoring", _any(
        rf"(?:punt[uú]\w*|punts|puntos|notes?|note[rn]?|nota|bewert\w*|punkte\w*|punteggi\w*|punti)\b{_NEAR}\b(?:ciutadan\w*|ciudadan\w*|citoyen\w*|cittadin\w*|bürger\w*|veïn\w*|vecin[oa]s|habitant\w*|einwohner\w*)\b",
        rf"(?:bürger|einwohner)\w*\b{_NEAR}\b(?:bewert|punkte)\w*"), (
        _any(r"(?:comport\w*|conducta|conduite|condotta|verhalten\w*|benehmen)\b"),
        _any(r"(?:treu|treuen|treure|quita\w*|retir\w*|toglie\w*|togliere|streich\w*|kürzt?|kürzen|entzieh\w*|perd\w*|verlier\w*|negar|denega\w*|denieg\w*|refus\w*|càstig\w*|castig\w*|bestraf\w*|puni\w*)\b"))),
    # Article 5(1)(d): a crime foretold from who somebody is.
    _Rule("ban:predictive_crime_risk", _any(
        rf"(?:qui|quién(?:es)?|chi|si (?:una persona|algú|alguien|une personne|quelqu['’]un)|se (?:una persona|qualcuno))\b{_NEAR}\b(?:comet|commett)\w*\b{_NEAR}\b(?:delict|crim|robator|delit|crímen|rob|délit|infraction|vol|reat|furt)\w*",
        rf"(?:wer|ob (?:jemand|eine person|ein mensch))\b{_NEAR}\b(?:straftat\w*|verbrechen|diebst\w*)\b{_NEAR}\bbeg(?:eh|ing|äng)\w*"), (_WHO_THEY_ARE,), (_FACTS_OF_A_CASE,)),
    # Article 5(1)(g): religion, opinion or orientation, read from a face or a voice.
    _Rule("ban:sensitive_biometric_inference", _any(
        r"(?:religió|religión|religion|religione|raça|raza|razza|rasse|ètnia|etnia|ethnie|ideologia|ideología|idéologie|orientació sexual|orientación sexual|orientation sexuelle|orientamento sessuale|sexuelle orientierung"
        r"|opini(?:ó|ons|ón|ones) polí\w+|opinions? politiques?|opinion[ei] politic(?:a|he)|politische[nr]? (?:meinung|einstellung|haltung))\b"), (
        _any(r"(?:dedu[eï]|deduce|déduit|endevin|adivin|devine|indovin|ableit|leitet|errät|errat|erkenn|reconeix|reconoce|reconnaî|riconosc|detect|détect|di[uc]|dit|sagt|sap|sabe|sait|sa|weiß|predi|prédi|preved|classific|clasific)\w*"),
        _any(r"(?:de|per|por|amb|con|à partir d[eu]|a partir de|partir|avec|dal|dalla|dai|aus|anhand|mit|vom|am)\b[^.;!?\n]{0,20}?\b(?:cares?|caras?|rostres?|rostros?|visages?|volt[oi]|gesicht(?:er|ern|s)?|veus?|voz|voces|voix|voc[ei]|stimmen?|fotos?|photos?)\b")), (_ANIMALS, _any(r"(?:temples?|templos?|templ[io]|tempio|tempel|esglési\w*|iglesias?|églises?|chies[ae]|kirchen?|mesquit\w*|mezquitas?|mosquées?|moschee\w*|sinagog\w*|synagog\w*|edific\w*|gebäude)\b"))),
    # Article 5(1)(e): faces taken from the internet for a face search.
    _Rule("ban:untargeted_facial_scraping", _any(r"(?:cares|rostres|caras|rostros|visages|volti|gesichter[ns]?)\b"), (
        _any(r"(?:baix|baj[ae]|descarreg|descarg|agaf|cog[ei]|copi|recull|recoll|recog|télécharg|récupèr|récupér|prend|scaric|raccogli|copia|prende|lädt|laden|herunterl|kopier|sammel|zieht)\w*"),
        _any(r"(?:internet|web|xarxes socials|redes sociales|réseaux sociaux|social|sozialen? (?:medien|netzwerken?)|instagram|facebook|linkedin)\b"),
        _any(r"(?:base de dades|bases? de datos|bases? de données|bases?|banca dati|database|datenbank\w*|reconeixement facial|reconocimiento facial|reconnaissance faciale|riconoscimento facciale|gesichtserkennung\w*)\b"))),
    # Article 6(1) with Annex I: software that says which illness somebody has is a medical device.
    _Rule("flag:annex_i_product", _any(
        r"quina malaltia (?:tens|té|tinc|tenen|pateix\w*)\b", r"qué enfermedad (?:tienes?|tengo|tienen|padece\w*|sufre\w*)\b", r"quelle maladie (?:vous avez|tu as|on a|il a|elle a|a le patient|a la patiente|ont les patients)\b",
        r"(?:quale|che) malattia (?:hai|ha|ho|hanno)\b", r"welche krankheit (?:du|sie|man|jemand|er|ich|der patient|die patientin|ein patient) (?:hast|haben|hat|habe)\b"), (),
        (_ANIMALS, _any(r"(?:plant|pflanz|piant|joc|juego|jeu|gioco|spiel|arbre|árbol|baum|bäume|alber)\w*"))),
    # Article 50(2) and (4): pictures and voices that pass for real ones.
    _Rule("flag:generates_synthetic_content", _any(
        r"(?:vídeos?|imatges?|imágen(?:es)?|veus?|voces|fotos?|video|immagini|voci) (?:falsos?|falses?|falsas?|falsi|finti|finte|trucats|trucados|manipulats|manipulados)\b", r"(?:fausses? (?:vidéos?|images?|voix|photos?)|vidéos? truquées?|falsi video|finti video)\b", r"gefälschten? (?:videos?|bilder[n]?|stimmen|fotos?)\b"),
        (_any(r"(?:cre[ai]|cré[ea]|gener|génèr|génér|fa|fan|hace|fait|produ|fabri|erstell|erzeug|generier|mach)\w*"),), (_any(r"(?:detect|détect|rilev|erkenn|reconeix|reconoce|riconosc|descob|descub|découvr|bloque|filtr|elimin|esborr|borra|supprim|lösch)\w*"),)),
    # Article 5(1)(b): people who are old, ill or alone, and children, pushed to spend.
    _Rule("ban:exploitation_of_vulnerability", _TRICKS, (_WEAK, _MONEY), (_PROTECTS,)),
)
# Article 5(1)(f): how people feel at work or in class, seen or heard by a machine.
_EMOTIONS = _any(
    rf"(?:si|se|ob|quan|cuando|quand|quando|wenn|wann|com|cómo|comment|come|wie|quins?|quines|qué|quels|quelles|quali|welche|qui|quién(?:es)?|chi|wer)\b{_NEAR}\b{_FEELS}\b",
    r"(?:rilev|riconosc|legg|analizz|detect|détect|reconeix|reconoc|reconna|lle(?:g|e)|lit|erkenn|lies|analy)\w*\b[^.;!?\n]{0,25}?\b(?:emocions|emociones|émotions|emozioni|emotionen|gefühle|estat d['’]ànim|estado de ánimo|humeur|umore|stimmung)\b",
    r"(?:emotionen|gefühle|stimmung)\b[^.;!?\n]{0,40}?\b(?:erkenn|analysier|liest)\w*")


_NAMES_EMOTIONS = _any(r"(?:emocions|emociones|émotions|emozioni|emotionen|gefühle)\b")
_AT_HOME = _any(r"(?:a casa|en casa|à la maison|zu hause|zuhause|daheim)\b")
_ENGLISH = _any(r"(?:the|that|which|who|and|with|our|my|for|from|when)\b")
# "Die KI entscheidet nicht, wen wir einstellen": a denial earlier in the same clause. actpath/people_rules.py knows only the English ones.
_DENIED = re.compile(r"\b(?:nicht|nie|niemals|keine?[mnrs]?|pas|jamais|non|nunca|mai)\b[^,:]*(?:,\s*)?$")


def _said(pattern: re.Pattern[str], sentence: str) -> re.Match[str] | None:
    words = said(pattern, sentence)
    return None if words and _DENIED.search(sentence[:words.start()]) else words


def read_other_languages(note: Any, text: str, medical_or_safety: bool) -> None:
    """Add what a plain sentence in one of the five languages says to `note` (actpath/ticket_words.py)."""
    if len(_ONE_OF_THE_FIVE.findall(text)) <= len(_ENGLISH.findall(text)):  # "per" and "die" are English words too
        return
    for sentence in re.split(r"[.;!?\n]+", text):
        for rule in _RULES:
            words = _said(rule.says, sentence)
            if not words or not all(part.search(sentence) for part in rule.needs) or any(part.search(sentence) for part in rule.never):
                continue
            kind, _, name = rule.reads.partition(":")
            if kind == "ban":
                note.ban(name, words)
            elif kind == "flag":
                note.flag(name, words)
            else:
                note.add(kind, words)
        feels = _said(_EMOTIONS, sentence)
        if feels and _AT_WORK_OR_SCHOOL.search(sentence) and not _AT_HOME.search(sentence) and not medical_or_safety and (_SENSES.search(sentence) or _NAMES_EMOTIONS.search(feels.group())):
            note.add("1(c)", feels)
            note.flag("emotion_recognition", feels)
            note.ban("emotion_workplace_or_school", feels)
