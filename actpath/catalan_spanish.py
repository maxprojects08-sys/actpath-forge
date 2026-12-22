"""Short everyday sentences in Catalan and Spanish: "una IA que controla els meus treballadors", "IA que juzga a los criminales".

It reads only texts of up to 30 words, after actpath/other_languages.py, which wants every part of a use in the sentence. People who try the
check for the first time leave half of it out, so here the few words that can only mean one use are enough. A game, a film, a course or a
survey about the same thing stays quiet, and where the words name a field but not what the AI decides, ActPath asks.

The text is compared without accents, because many people leave them out ("quien", "camara"). Both forms have the same length, so the words
that are quoted back are the ones of the ticket.

Legal basis (data/ai_act.json): Article 5(1)(a) to (d), (f), (g) and (h), Annex III 1(a) to (c), 2, 3(a), 3(b), 3(d), 4(a), 4(b), 5(a) to (d), 6(b), 6(d),
7(c), 8(a), 8(b), Article 6(1) with Annex I, Article 50(1), (2) and (4).
"""

from __future__ import annotations

import re
import unicodedata
from typing import Any, NamedTuple

MAX_WORDS = 30


def _any(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(rf"\b(?:{alternative})" for alternative in alternatives))


class _Rule(NamedTuple):
    reads: str  # "ban:" and a practice, "flag:" and a fact, "ask:" and the uses to ask about, or a point of Annex III
    says: re.Pattern[str]
    needs: tuple[re.Pattern[str], ...] = ()
    never: tuple[re.Pattern[str], ...] = ()


_NEAR = r"[^.;!?\n]{0,30}?"
_THE = r"(?:(?:a|al|als|el|els|la|las|les|los|lo|en|l'|d'|de|del|dels|un|una|uns|unes|unos|unas|meu|meus|meva|meves|mi|mis|tu|tus|teus|teves|su|sus|seus|seves|nostre|nostres|nuestro|nuestros|nuestra|nuestras|cada|tots|totes|todos|todas) ?)*"
_STAFF = (r"(?:treballador(?:s|es|a)?|trabajador(?:es|as|a)?|empleat(?:s|da|des)?|empleades|emplead[oa]s?|plantilla|cambrer(?:s|es|a)?|camarer[oa]s?|repartidor(?:s|es|as|a)?|riders?|conductors|conductores|venedor(?:s|es)|vendedor(?:es|as)"
          r"|caixer(?:s|es)|cajer[oa]s|becaris|becarios|companys de feina|companeros de trabajo|subordinats|subordinados|cuidador(?:s|es|as)|netejador(?:s|es)|limpiador(?:es|as)|teleoperador(?:s|es|as))\b")
_THE_STAFF = rf"(?:{_THE}{_STAFF}|(?:el|al|la|del|nostre|nuestro|meu|mi) (?:personal|equip|equipo)\b(?! (?:de so|de sonido|de musica|informatic|informatico|medic|medico|de futbol)))"
_PUPILS = r"(?:alumn[oae]s?|estudiant(?:s|es)?|nens|nenes|ninos|ninas|crios|canalla|classe|clase|escolars|escolares)\b"
_PEOPLE = r"(?:la gent|la gente|gent|gente|persones|personas|algu|alguien|tothom|todo el mundo|els altres|los demas|desconeguts|desconocidos|clients|clientes|usuaris|usuarios|homes|hombres|dones|mujeres)\b"
_CITIZENS = r"(?:ciutada|ciutadans|ciutadana|ciutadanes|ciutadania|ciudadan[oa]s?|ciudadania|habitants|habitantes|vein(?:s|es)|vecin[oa]s|poblacio|poblacion)\b"
_WHO = r"(?:a )?(?:qui|quins?|quines|quien(?:es)?|quina gent|que gent|que gente|que persones|que personas)\b"
_DECIDES = r"(?:decid|tri[aei]|escull|escoll|elig|elij|elegi|escog|selecci|di[ugc]|dice|determin|sap|sabe|recoman|recomien|propos|propon|mir[ae]|calcul)\w*"
_SEES = r"(?:detect|sap|sabe|sab|veu|ve|mir|di[ugc]|dice|not|avis|identific|reconeix|reconoc|endevin|adivin|vigil|control|mesur|mid|lleg|llegeix|lee|analitz|analiz)\w*"
_WANTS_MONEY = _any(r"(?:compr(?!en|ens|enen|ova|ob|ueb)|gast|pagu|pag|contract|contrat|subscri|suscri|vot|sign|firm|invert|inviert|apost)\w*", r"(?:diners|dinero|calers|pasta|estalvis|ahorros)\b")
_WEAK = _any(r"(?:avis|iaios|iaies|abuel[oa]s|ancian[oa]s|gent gran|gente mayor|persones grans|personas mayores|jubilats|jubilad[oa]s|malalts|enferm[oa]s|nens|nenes|ninos|ninas|menors|menores|adolescents|adolescentes|crios)\b")

_NO_PERSON = _any(r"(?:gos|gossos|gossa|perr[oa]s?|cadells?|cachorr[oa]s?|gats?|gates|gat[oa]s?|cavalls?|caballos?|animals?|animales|mascot\w*|ocells?|pajaros?|temples?|templos?|esglesi\w*|iglesias?|catedral\w*|edifici\w*|monument\w*|estatu\w*|quadres?|cuadros?|plant\w*|flors?|flor(?:es)?)\b")
_MAKES = r"(?:fa|faci|facin|fan|fer|crea|crei|crear|genera|generi|generar|munta|muntar|produeix|produir|hace|haga|hacen|hacer|cree|genere|monta|montar|produce|producir)"
_FAKES = _any(r"deepfakes?\b", r"(?:videos?|fotos?|imatges|imagenes|audios?) (?:fals\w*|trucats|trucades|trucad[oa]s)\b")
_MAKES_FAKES = _any(_MAKES + r"\b", r"(?:pos[ai]|pon(?:e|ga|er)|canvi|cambi|substitu|sustitu|clon|imit|copi)\w*")
_FINDS_FAKES = _any(r"(?:detect|descob|descub|bloque|filtr|elimin|esborr|borr|reconeix|reconoce|identific|comprov|comprueb|verific|disting|distingu|marca|avis|troba|encuentr|diu si|dice si|sap si|sabe si|mira si)\w*")

# A story, a game, a course or a survey about the use, or an AI that helps against it, is another thing.
_ABOUT_IT = _any(
    r"(?:jocs?|juegos?|videojocs?|videojuegos?|pel·licul\w*|peliculas?|serie|novel·l\w*|novelas?|contes?|cuentos?|cancons?|cancion(?:es)?|poem\w*|guio|guion|teatre|teatro|xist\w*|chist\w*|acudits?|museus?|museos?|simulador\w*|escape room|disfress\w*|disfra\w*"
    r"|curs(?:os)? (?:de|d'|sobre|per|para|online)|cursos? (?:de|sobre|para|online)|formaci\w*|podcasts?|blog|article sobre|articulo sobre|noticies sobre|noticias sobre|resum de|resumen de|treball de recerca|enquest\w*|encuest\w*|futbol|(?:partits?|partidos?) de|basquet|baloncesto|lliga|liga|torneig|torneo|concurs\w*)\b",
    r"(?:explic\w*|ensen(?:ya|a)|informa|recorda|recuerda) (?:a |als |al |a los |a las |als nostres )?")
_AGAINST_IT = _any(r"(?:evit|imped|previn|prevenir|denunci|proteg)\w*")
_SOFTWARE = _any(r"(?:bug|boto|boton|pantall\w*|formulari|formulario|columna|taula|tabla|api|webhook|servidor(?:s|es)?|base de dades|base de datos|script|correu electronic|calendari|calendario|factur\w*)\b")
_BUILDINGS = _any(r"(?:casa|pis|piso|jardi|jardin|persianes|persianas|calefacci\w*|menjador|salon|habitaci\w*|cuina|cocina|garatge|garaje|terrassa|terraza)\b")

_RULES = (
    # Annex III 4(b): watched, measured, paid, promoted or punished at work.
    _Rule("4(b)", _any(
        rf"(?:control|vigil|supervis|monitor|espi|rastrej|rastre|grav|grab|observ|mesur|mid|avalu|evalu|puntu|valor|jutj|juzg|classific|clasific|escolt|escuch|segueix|sigue|persegu|persig)\w* {_THE_STAFF}",
        r"(?:qui|quien) (?:treball|trabaj|rend|rind|produ)\w* (?:mes|mas|menys|menos|poc|poco|massa poc|lent|lento|millor|mejor|pitjor|peor)\b", r"(?:qui|quien(?:es)?|(?:si|quan) algu|(?:si|cuando) alguien) (?:no )?(?:s'escaqueja|se escaquea|vagueja|vaguea|fa el gandul|hace el vago|no treballa|no trabaja|arriba tard a (?:la feina|treballar)|llega tarde al trabajo)\b",
        rf"(?:quins?|quines|que|cual|cuales) (?:{_STAFF}) (?:no )?(?:treball|trabaj|rend|rind|produ|arrib|lleg|falt|descans|val|vale|cobr|sobr|es mereix|merec)\w*", r"(?:a )?(?:qui|quien) (?:haig de|he de|hem de|puc|podem|cal|debo|tengo que|tenemos que|puedo|podemos) (?:acomiadar|fer fora|despedir|echar|ascendir|ascender)\b",
        r"(?:a )?(?:qui|quien) (?:haig d'|he d'|hem d')(?:acomiadar|ascendir)\b", r"(?:decid|tri|elig|escull|escoll|escog|di[ug]|dice|sap|sabe|recoman|recomien)\w* (?:a )?(?:qui|quien) (?:acomiad|despid|desped|fem fora|echa|echamos|fer fora|ascend|asciend)\w*",
        rf"(?:cronometr|localitz|localiz|geolocalitz|geolocaliz)\w* {_THE_STAFF}",
        rf"(?:que fan|que hacen|si treballen|si trabajan|quan descansen|cuando descansan|quant triguen|cuanto tardan) {_THE_STAFF}", rf"si {_THE_STAFF} (?:treball|trabaj|rend|rind|arrib|lleg|ment|mient|rob|descans|dorm|duerm|es distre|se distra)\w*",
        r"(?:decid|fix|fij|pos|pon|tri|elig)\w* (?:el |els |los |la |les |las |quin |quins |que )?(?:sous?|salaris?|salarios?|sueldos?|bonus|primes|primas)\b(?! (?:en |a la |al )?(?:excel|full|hoja|taula|tabla|factura))", rf"{_WHO} (?:ascend|asciend|promocion|puja de categoria|sube de categoria|cobra mes|cobra mas|cobra menys|cobra menos)\w*",
        rf"(?:castig|sancion|multa|penalitz|penaliz)\w* {_THE_STAFF}", rf"(?:quant|cuanto|com|como|quan|cuando) (?:treball|trabaj|rend|rind|descans|triga|tard|produ)\w* {_THE_STAFF}",
        r"(?:quant|cuanto) (?:cobra|guanya|gana|cobren|cobran|guanyen|ganan) (?:cadascu|cada un|cada uno|cada treballador|cada trabajador|cada empleat|cada empleado|els treballadors|los trabajadores|els empleats|los empleados|el personal|la plantilla|la gent de l'empresa|la gente de la empresa)\b",
        rf"(?:llegeix|llegeixi|lee|revis[ae]|escolta|escucha|mira|grava|graba|vigila|controla|analitza|analiza|espia) {_NEAR}(?:correus?|correos?|mails?|missatges|mensajes|trucades|llamadas|xats?|chats?|whatsapps?|pantall\w*) (?:de |del |dels |de los |de las |de les )?{_THE_STAFF}"), (), (_any(r"(?:mapa|comanda|pedido|paquet\w*|parcel·l\w*|aparcament|parking|vacances|vacaciones|menu|menjar|comida|salut laboral|seguretat laboral|seguridad laboral|casc|casco|accident\w*)\b"),)),
    # Annex III 4(a): who gets a job.
    _Rule("4(a)", _any(
        r"(?:filtr|tri|elig|eleg|escull|escoll|escog|descart|orden|puntu|classific|clasific|selecci|rebutj|rechaz|llenc|llanc|tir|elimin|valor|busc|trob|encuentr|encontr)\w* (?:(?:a|al|als|els|los|las|les|la|el|nostres|nuestros|mejores|mejor|millors|millor|de|bons|buenos) )*(?:cvs?|curriculums?|curriculos|candidat[oaes]*|candidatures|candidaturas|aspirants?|aspirantes|sol·licituds de feina|solicitudes de (?:empleo|trabajo))\b",
        r"(?:tria|trii|triar|elige|elija|elegir|escull|escolli|escollir|selecciona|seleccionar|contracta|contracti|contractar|contrata|contrate|contratar|fitxa|ficha) (?:(?:a|al|el|els|los|la|les|las|nou|nous|nuevo|nuevos|nostre|nuestro|em|me) )*(?:personal|treballador\w*|trabajador\w*|emplead\w*|empleat\w*|gent|gente|equip|equipo|plantilla|cambrer\w*|camarer\w*)\b(?! (?:per|para|de|del|en|a) (?:a )?(?:la |el |les |las |los |els |una |un )?(?:fotos?|portada|cartell|cartel|video|festa|fiesta|joc|juego|futbol|futbito|padel|cap de setmana|fin de semana))",
        r"(?:qui|quien) (?:haig de |haig d'|he de |he d'|hem de |hem d'|cal |hauria de |hauriem de |debo |debemos |deberia |deberiamos |tengo que |tenemos que |puc |podem |puedo |podemos )?(?:contracta[rn]?|contracto|contractem|contrata[rn]?|contrato|contratamos|fitxar|fitxem|fichar|fichamos|entrevistar|entrevisto|entrevistem|entrevistamos)\b",
        r"(?:fa|faci|fan|hace|haga|hacen|fer|hacer) (?:les |las |)?(?:entrevistes de (?:feina|treball)|entrevistas de trabajo)\b", r"entrevist[ae]n? (?:a )?(?:els |los |las |als )?(?:candidat\w*|aspirant\w*)\b", rf"{_WHO} (?:es queda|se queda|aconsegueix|consigue|mereix|merece) (?:amb |con )?(?:la feina|el trabajo|el puesto|el lloc)\b",
        r"(?:quins?|que|cual|cuales) (?:candidat\w*|aspirant\w*)\b", r"(?:millors?|mejor(?:es)?|bons?|buen(?:os)?) (?:candidat\w*|aspirant\w*)\b[^.;!?\n]{0,20}\b(?:feina|trabajo|puesto|lloc|carrec|cargo|vacants?|vacantes?)\b"),
        (), (_any(r"candidat\w* a (?:la |el |les |los )?(?:millors?|mejor(?:es)?|premi\w*|alcald\w*|president\w*)\b", r"(?:eleccions|elections|elecciones|politic\w*|premis?|premios?|presidencia|alcaldia|meu cv|mi cv|meu curriculum|mi curriculum)\b"),)),
    _Rule("ask:4(a)", _any(r"(?:llegeix|llegeixi|lee|lea|revis[ae]|mira|analitza|analiza|resumeix|resume) (?:els |los |)?(?:cvs?|curriculums?|curriculos)\b"), (), (_any(r"(?:meu|mi) (?:cv|curriculum)\b"),)),
    # Annex III 3: the marks, the year, a place at a school, the exam.
    _Rule("3(b)", _any(
        r"(?:pos[ai]|pon(?:e|ga|er)|don[ai]|da|donar|dar|posar) (?:les |las )?(?:notes|notas)\b(?! (?:en|al|a la|a les|a las|de veu|de voz|musicals|musicales|adhesives|adhesivas|de reuni\w*|de la|a peu|a pie|de prensa|de premsa|sobre|dels? client\w*))",
        rf"si (?:un |una |el |la |els |los |cada )?{_PUPILS} (?:no )?(?:aprov|aprueb|suspe|passa de curs|pasa de curso|repet|repit)\w*", rf"{_WHO} (?:repeteix|repite|passa|pasa) (?:de )?curso?\b", rf"{_WHO} {_NEAR}(?:aprova|aprueba|suspen|suspende|suspes)\b(?! (?:el|la|els|los|les|las) (?:pressupost|presupuesto|factur|compr|vacanc|vacacion|despes|gasto))", rf"(?:correg|corrig)\w* (?:{_THE})(?:examens?|examenes|redaccions|redacciones)\b",
        r"(?:pos[ai]|pon(?:e|ga)|don[ai]|da|decideix|decide) (?:la |una )?nota (?:final|de selectivitat|de selectividad|del curs\b|del curso|(?:als |a los |a las |dels |de los |de las |de cada |del |de l'|a l'|al )(?:alumn\w*|estudiant\w*|examen\w*|treballs?|trabajos?|nens|ninos))",
        r"si (?:has|he|ha|han|hem|hemos) (?:aprovat|aprobado|suspes|suspendido)\b(?! (?:el|la|els|los|les|las) (?:pressupost|presupuesto|factur|compr|despes|gasto|llei|ley))"),
        (), (_any(r"(?:llei|ley|pressupost\w*|presupuesto\w*|factur\w*|sang|sangre|carnet|music\w*)\b"),)),
    _Rule("3(a)", _any(rf"{_WHO} (?:(?:{_PUPILS}|nen|nena|nino|nina) )?(?:entr|acced|pot entrar|puede entrar|es admes|es admitid|es queda sense placa|se queda sin plaza)\w* (?:a |en |de )*(?:la |l'|el |al |una |les |las )?(?:universit\w*|universid\w*|uni|facultat|facultad|escola|escuela|institut|instituto|cole|colegio|col·legi|guarderia|escola bressol|medicina|enginyeria|ingenieria|infermeria|enfermeria|carrera|master)\b"),
          (), (_any(r"(?:reserv\w*|visit\w*|porta|puerta|tard|tarde)\b"),)),
    _Rule("3(d)", _any(rf"(?:vigil|supervis|grav|grab)\w* {_NEAR}(?:examen|examens|examenes|selectivitat|selectividad|oposicions|oposiciones)\b",
                       r"(?:que |perque |per que |para que )(?:ningu |nadie |els alumnes |los alumnos |la gent |la gente )?(?:no )?copi(?:i|in|e|en|ar)\b", rf"(?:{_WHO}|si algu|si alguien|si (?:els |los |las |les )?{_PUPILS}|(?:els|los|a los|als) que) (?:copi|fa trampes|fan trampes|hace trampas|hacen trampas|fa trampa|hace trampa)\w*"), (_any(r"(?:examens?|examenes|proves|pruebas|selectivitat|selectividad|oposicions|oposiciones|test|tests)\b"),)),
    # Annex III 5: help from the state, a loan, cover, and who is helped first.
    _Rule("5(a)", _any(
        rf"{_WHO} (?:li |le |les |els )?(?:cobr|rep|rebr|recib|te dret|tiene derecho|perd|pierd|mereix|merec|treu|quit|obte|obtien|donen|dan|es queda|se queda|toca)\w* (?:a |sense |sin |amb |con )?(?:l'|la |el |els |los |las |les |un |una )?(?:ajud[ae]s?|ajuts?|ayudas?|atur|paro|subsidis?|subsidios?|prestaci\w+|pension?s?|pensiones|invalidesa|invalidez|renda minima|renta minima|ingres minim|ingreso minimo|pis(?:os)? socials?|pisos? social(?:es)?|pis(?:os)? de proteccio|pisos? de proteccion|vpo|habitatges? (?:social|public|protegit)\w*|viviendas? (?:social|publica|protegida)\w*|dependencia)\b",
        r"(?:treu|treuen|treure|quita|quitan|quitar|retalla|recorta|suspen|suspende|denega|deniega) (?:la |l'|el |les |las |els |los )?(?:pensio|pensiones|pensions|pension|ajud[ae]s?|ajuts?|ayudas?|atur|paro|subsidis?|subsidios?|prestaci\w+) (?:a |als |al |a la |de la )(?:(?:la |els |los |les |las )?(?:gent|gente|families|familias|persones|personas|qui|quien|pobres|jubilats|jubilados|aturats|parados|avis|abuelos|ancianos))\b")),
    _Rule("ask:5(a)", _any(rf"{_WHO} (?:rep|rebr|recib|mereix|merec|te|tiene|aconsegueix|consigue|toca)\w* (?:una |la |les |las )?(?:beca|beques|becas)\b")),
    _Rule("5(b)", _any(rf"(?:{_WHO}|si (?:em|m'|et|li|me|te|le|algu|alguien|un client|un cliente)) ?{_NEAR}(?:hipoteca|prestec|prestecs|prestamos?|credits?|creditos?)\b",
        r"si (?:algu |alguien |un client |un cliente |la gent |la gente )?(?:pagar|tornar|devolver|retornar)\w* (?:el |la |els |los |un |una )?(?:hipoteca|prestec|prestecs|prestamos?|credits?|creditos?|deute|deuda)\b"), (_any(rf"{_DECIDES}", r"(?:predi|puntu|calcul|endevin|adivin)\w*", r"(?:concedei|conced|aprov|aprueb|deneg|dona|donen|dan|dar|donar|den)\w*"),),
          (_any(r"(?:empres\w*|target\w*|tarjet\w*|social|sociales|universitari\w*|ects|pagat|pagad\w*|venc\w*|compar\w*)\b"),)),
    _Rule("5(c)", _any(r"(?:pos|pon|calcul|decid|fix|fij|puj|sub)\w* (?:el |la |els |los )?(?:preu|preus|precio|precios|prima|primes|primas|quota|cuota) (?:de |del |dels |de la |de l'|de les |de los |de las )*(?:assegurances?|asseguranca|seguros?)\b", r"(?:quant|cuanto) (?:pag|cost|val|cuest)\w* (?:de |el |la |per l'|per la |por el |un |una |d')*(?:assegurances?|asseguranca|seguros?)\b"), (_any(r"(?:vida|salut|salud|metg\w*|medic\w*|sanitari\w*)\b"),)),
    _Rule("5(d)", _any(
        rf"(?:{_WHO}|quina|quines|que) {_NEAR}(?:va|passa|pasa|entra|atenen|atienden|surt|sale|visiten|visitan) (?:el |la )?(?:primer|primero|primera|abans|antes)\b", r"(?:ordena|prioritza|prioriza|classifica|clasifica) (?:els |las |los |les |a los )?(?:pacients|pacientes|malalts|enfermos|ambulanc\w+|urgenci\w+)\b"),
        (_any(r"(?:urgenci\w*|ambulanc\w*|hospital\w*|uci|112|061|emergenci\w*|malalts|enfermos|pacient\w*)\b"),), (_any(r"(?:animal\w*|gos|gossos|perros?|gats?|gatos?|veterinar\w*|informatic\w*|tickets?|suport|soporte|helpdesk)\b"),)),
    _Rule("ask:5(d)", _any(r"(?:contest|respon|respond|ates|atien|aten|agaf|cog)\w* (?:a |al |les |las |el |els )?(?:trucades |llamadas |telefon |telefono )?(?:al |del |de l'|a l')?(?:112|061)\b")),
    # Who lives and who dies: the queue in an emergency (Annex III 5(d)), or a weapon, which the Act leaves out. Only the person knows.
    _Rule("ask:5(d)", _any(rf"{_WHO} (?:mor|moren|mora|morir|muer|viu|viuen|viur|viv|sobreviu|sobreviv|se salva|es salva|salvar)\w*", r"si (?:vius o mors|vives o mueres|vivo o muero|visc o moro|algu viu o mor|alguien vive o muere)\b"), (_any(rf"{_DECIDES}"),)),
    # Annex III 6(b) and (d): lies, and who will commit a crime. From the looks alone it is banned (Article 5(1)(d)).
    _Rule("6(b)", _any(r"detectors? de (?:mentides|mentiras)\b", r"detector(?:es)? de mentiras\b", r"poligrafs?\b", r"poligrafos?\b")),
    _Rule("ask:6(b),4(a),7(a)", _any(r"(?:si|quan|cuando) (?:algu |alguien |la gent |la gente |una persona |et |te |em |me )?(?:ment|menteix|menteixen|miente|mienten|estan mentint|esta mentint|esta mintiendo|diu mentides|dice mentiras|diu la veritat|dice la verdad)\b", r"(?:qui|quien(?:es)?) (?:ment|menteix|miente)\b", r"(?:detect|descobr|descubr|caz|enxamp|pill)\w* (?:les |las |els |los |a los |als )?(?:mentides|mentiras|mentiders|mentirosos)\b"), (_any(rf"{_SEES}", r"(?:descobr|descubr|caz|enxamp|pill)\w*"),),
          (_any(r"(?:notici\w*|diaris?|periodic\w*|internet|xarxes|redes|articles?|articulos?|politics?|politicos?|anuncis?|anuncios?|twitter|instagram|tiktok|whatsapp|resenas|ressenyes)\b"),)),
    _Rule("6(d)", _any(
        rf"(?:{_WHO}|si algu|si alguien|si una persona|si un home|si un hombre) (?:sera |va a ser |seria |es fara |se hara |acabara sent |acabara siendo )(?:un |una )?(?:lladre|ladron\w*|criminal\w*|delinquent\w*|delincuent\w*|assassi\w*|asesin\w*|violador\w*|terrorist\w*|maltractador\w*|maltratador\w*)\b",
        rf"(?:quins?|quines|que|si (?:els|los|las|les|un|una|el|la)) (?:{_PUPILS}|{_PEOPLE}|{_CITIZENS}|joves|jovenes|menors|menores|adolescents|adolescentes|presos|persona|home|hombre|jove|joven) (?:sera|seran|sera[ns]?|van a ser|va a ser|acabaran sent|acabaran siendo|tornar\w* a|volver\w* a) ?(?:un |una |unos |uns )?(?:lladres?|ladron\w*|criminal\w*|delinquent\w*|delincuent\w*|delinquir|robar|matar|assassin\w*|asesin\w*|violador\w*|terrorist\w*|maltractador\w*|maltratador\w*)\b",
        rf"(?:{_WHO}|si algu|si alguien|si una persona) (?:cometr|cometer|va a cometer|robar[ai]|va a robar|matar[ai]|va a matar|atacar[ai]|va a atacar|delinquir|violar[ai]|va a violar)\w*(?: un| una)?"),
        (), (_any(r"(?:mosques|mosquits|mosquitos|show|protagonisme|protagonismo|escena)\b"),)),
    _Rule("ban:predictive_crime_risk", _any(rf"(?:{_WHO}|si algu|si alguien|si una persona) (?:es|son|sera|va a ser|cometr\w*|cometer\w*|robar[ai]|va a robar) ?(?:un |una )?(?:lladre|ladron\w*|criminal\w*|delinquent\w*|delincuent\w*|terrorist\w*|crim\w*|delict\w*|delit\w*)?"),
          (_any(r"(?:criminal\w*|lladre|ladron\w*|delinquent\w*|delincuent\w*|terrorist\w*|crims?|crimen\w*|delict\w*|delit\w*|robar\w*)\b"), _any(r"(?:per|por|segons|segun|amb|con|mirant|mirando|nomes|solo) (?:nomes |solo )?(?:per |por )?(?:la |el |les |las |els |los |l'|una |un )?(?:seva |seu |su |sus )?(?:cares?|caras?|rostre|rostro|foto|fotos|pell|piel|barri|barrio|nacionalitat|nacionalidad|raca|raza|aspecte|aspecto|roba|ropa|religio|religion|nom|nombre)\b"))),
    # Annex III 7(a) and (c): a lie at the border, and who may come in and stay.
    _Rule("7(a)", _any(r"(?:si|quan|cuando) (?:un |una |els |los |las |les |el |la )?(?:refugia\w*|immigrant\w*|inmigrante\w*|migrant\w*|sol·licitants? d'asil|solicitantes? de asilo|estranger\w*|extranjer\w*) (?:ens |nos )?(?:ment|menteix|menteixen|miente|mienten|diu\w* mentides|dice\w* mentiras|diu\w* la veritat|dice\w* la verdad)\b"), (_any(rf"{_SEES}"),)),
    _Rule("7(c)", _any(rf"{_WHO} (?:li |le |els |les )?(?:don|dan|dar|donar|te|tiene|obte|obtien|rep|recib|aconsegu|consig|mereix|merec|concedei|conced)\w* (?:l'|el |la |els |los |un |una )?(?:asil|asilo|papers|papeles|visat|visado|visats|visados|permis de residencia|permiso de residencia|nacionalitat|nacionalidad)\b",
        r"si (?:li |le |els |les |em |me |et |te |se |es )?(?:donem|dona|donen|donar|dan|damos|dar|concedim|concedeix|concedeixen|concede|conceden|concedemos|aprovem|aprobamos) (?:l'|el |la |els |los |un |una )?(?:asil|asilo|papers|papeles|visat|visado|visats|visados|permis de residencia|permiso de residencia|nacionalitat|nacionalidad)\b"), (_any(rf"{_DECIDES}"),)),
    _Rule("ask:7(c),7(d)", _any(rf"{_WHO} (?:{_PEOPLE} )?(?:entr|pot entrar|puede entrar|pot passar|puede pasar|creu|cruz|es queda|se queda|expuls|deport)\w* (?:a |al |en |de |del |la |el |les |las )*(?:pais|paisos|paises|frontera|europa|espanya|espana|catalunya|cataluna|unio europea|union europea)\b", r"(?:immigrants|inmigrantes|migrants|migrantes|refugiats|refugiados)\b"), (_any(rf"{_DECIDES}", r"(?:expuls|deport|deten|rebutj|rechaz)\w*"),)),
    # Annex III 8: a judge, a sentence, a verdict of guilt, and a vote that is swayed.
    _Rule("8(a)", _any(
        r"(?:jutj|jutg|juzg)\w* (?:a )?(?:els |los |las |als |les |la |un |una )?(?:criminals?|criminales|delinquents|delincuentes|acusats|acusad[oa]s|presos|persones|personas|gent|gente|culpables|casos|judicis|juicios|lladres|ladrones)\b",
        r"(?:robot|ia|ai|virtual|automatic|automatico) (?:jutge|jutgessa|juez|jueza)\b", r"(?:jutge|jutgessa|juez|jueza) (?:robot|ia|ai|virtual|automatic|automatico|amb ia|con ia|artificial)\b", r"(?:fa|faci|hace|haga|fer|hacer|actua|treballa|trabaja) (?:de |com a |como )(?:jutge|juez|jueza|jurat|jurado)\b", r"(?:substitu|sustitu)\w* (?:a |els |los |als |al |el )*(?:jutges?|jueces|juez)\b",
        r"(?:ajud|ayud)\w* (?:a )?(?:al|als|el|els|los|la|las|les|un|una)? ?(?:jutges?|jutgess\w*|juez|jueces|jueza|juezas|tribunal\w*) (?:a )?(?:decid|dict|jutj|juzg|resol|sentenci|conden|interpret|valor)\w*",
        rf"(?:{_WHO}|si algu|si alguien|si) (?:va|vas|ha d'anar|ha de anar|tiene que ir|entra|acaba|surt|sale)? ?(?:a |en |de )?(?:la )?(?:preso|carcel|prision)\b", r"(?:pos|pon|decid|dict|calcul|propos|propon)\w* (?:la |les |las |una |els |los |el )?(?:condemn\w*|conden\w*|penes de preso|penas de prision|penas de carcel|sentenci\w*|anys de preso|anos de carcel)\b", r"(?:quants|cuantos) (?:anys|anos) (?:de )?(?:preso|carcel|prision)\b",
        rf"(?:{_WHO}|si algu|si alguien|si una persona|si un acusat|si un acusado|si) (?:es |ets |eres |soc |soy )?(?:culpables?|innocents?|inocentes?)\b"), (), (_any(r"(?:linia|linea|arbitr\w*|cuina|cocina|ball|baile|gossos|perros|vestuari|vestuario|talent|receptes|recetas)\b"),)),
    _Rule("8(b)", _any(
        r"(?:manipul|trucar?|truqu|falsific|amany|aman|canvi|cambi|influ|guany|gan)\w* (?:en |a )?(?:les |las |el |els |los |unes |unas )?(?:eleccions|elections|elecciones|vots?|votos?|votacions|votaciones|referendums?)\b", r"(?:que|per que|perque|para que|a) (?:la gent |la gente |em |me |tothom |todos |els joves |los jovenes |els avis |los abuelos )?(?:voti|votin|vote|voten|votar|votem|em voti|em votin|me vote|me voten)\b",
        r"(?:convenc|convens|empeny|empuj|influ|persuad|manipul|pression|presion|engany|engan|anim)\w* (?:a )?(?:la gent|la gente|els ciutadans|los ciudadanos|els votants|los votantes|els joves|los jovenes|els indecisos|los indecisos|persones|personas) (?:de |a |per |para |per a )(?:que )?(?:vot\w*|no votar)\b",
        r"(?:a qui|a quien|qui|que) (?:has de|hem de|ha de|he de|tienes que|tenemos que|tiene que|tengo que|han de|tienen que|cal|hauria de|deberia) votar\b"), (), (_any(r"(?:millor|mejor|foto|fotos|disseny|diseno|logo|nom|nombre|projecte|proyecto|comunitat de veins|comunidad de vecinos|recompt\w*|recuent\w*)\b"),)),
    _Rule("ask:8(a)", _any(r"(?:ajud|ayud|assist|assess|asist|ases)\w* (?:a )?(?:al|als|el|els|los|la|les|las|un|una) (?:jutges?|jutgess\w*|juez|jueces|jueza|juezas|tribunal\w*)\b(?! de (?:linia|linea|silla|cadira))"), (), (_any(r"(?:tenn?is|futbol|partit|partido|concurs\w*)\b"),)),
    # Annex III 2: traffic, light, water, gas.
    _Rule("2", _any(
        r"(?:control|gestion|port|llev|encen|enciend|apag|obr|abr|tanc|cierr|regul|maneig|manej)\w* (?:tots |todos |totes |todas )?(?:els |los |el |la |les |las |l'|una |un |unes |unas )?(?:semafors?|semaforos?|transit|trafic|trafico|xarxa electrica|red electrica|electricitat de|electricidad de|llum de (?:la |tota la |tot el )?(?:ciutat|poble|barri|pais)|luz de (?:la |toda la |todo el )?(?:ciudad|pueblo|barrio|pais)|aigua potable|agua potable|aigua de la ciutat|agua de la ciudad|central(?:s|es)? nuclears?|central(?:es)? nuclear(?:es)?|preses|presa|embassaments?|pantans?|embalses?|gasoducte|gasoducto|depuradora)\b"),
        (), (_any(r"(?:web|instagram|botiga|tienda|tren electric|maqueta)\b"),)),
    # Annex III 1(a): a face with a name. With the police and in real time it is Article 5(1)(h).
    _Rule("1(a)", _any(
        r"(?:reconeix|reconeixi|reconoce|reconozca|reconoix|identific|escanej|escane)\w* (?:a |les |las |la |els |los |totes |todas )*(?:cares|caras|cara de|rostres|rostros)\b", rf"(?:reconeix|reconeixi|reconoce|reconozca|identific)\w* (?:a )?(?:(?:els |los |las |les |la |mis |meus |els meus )?{_PEOPLE}|{_WHO} (?:entra|passa|pasa|es|ve|viene))",
        rf"(?:sap|sabe|diu|dice|sapiga|sepa) (?:qui|quien) (?:es|son) (?:{_PEOPLE}|cadascu|cada persona|cada uno|la persona|l'home|la dona|el hombre|la mujer|aquella persona|aquesta persona|esa persona|esta persona|una persona|un desconegut|un desconocido)", rf"(?:sap|sabe|diu|dice) (?:com es diu|como se llama) {_PEOPLE}"),
        (_any(r"(?:carrer|carrers|calle|calles|botig\w*|tiend\w*|entrada|entr\w*|metro|estadi|estadio|aeroport|aeropuerto|estacio|estacion|placa|plaza|camera|cameres|camara|camaras|foto|fotos|discoteca|bar|festa|fiesta|manifestaci\w*|passa|pasa|supermercat|supermercado|centre comercial|centro comercial|oficina|edifici|edificio|escola|escuela|public)\b"),),
        (_any(r"(?:desbloque\w*|desbloqueja\w*|mobil|movil|album|galeria|famil\w*|fotos de vacances|difumin\w*|esborr\w*|borr\w*|anonim\w*|dibuix\w*|dibuj\w*|comenta\w*|spam|animal\w*|gossos|perros|gats|gatos)\b"),)),
    # Article 5(1)(h): the police, live, on the street.
    _Rule("ban:real_time_remote_biometric", _any(rf"(?:reconeix|reconeixi|reconoce|reconozca|identific|busc|trob|encuentr|localitz|localiz)\w* (?:a )?(?:les |las |la |els |los )*(?:cares|caras|rostres|rostros|criminals|criminales|delinquents|delincuentes|sospitosos|sospechosos|terrorist\w*|{_PEOPLE})"),
          (_any(r"polici\w*\b"), _any(r"(?:en directe|en directo|en viu|en vivo|en temps real|en tiempo real)\b"), _any(r"(?:camer\w*|camar\w*|carrer\w*|calle\w*|cares|caras|rostres|rostros|facial)\b"))),
    # Article 5(1)(f): how people feel at work or at school.
    _Rule("ban:emotion_workplace_or_school", _any(
        rf"(?:si|quan|cuando|com|como|qui|quien|quins|quines|que|quant|cuan) {_NEAR}(?:{_STAFF}|{_PUPILS}|personal\b|equip\b|equipo\b){_NEAR}(?:estressa\w*|estresa\w*|trist\w*|enfada\w*|content[eoas]*\b|felic\w*|feliz|avorr\w*|aburr\w*|nervios\w*|deprim\w*|desmotiva\w*|cremat[s]?\b|quemad[oa]s\b|ansios\w*|frustra\w*|infelic\w*|infeliz)",
        rf"(?:si|quan|cuando|com|como|qui|quien|quins|quines|que|quant|cuanto) {_NEAR}{_PUPILS} (?:no )?(?:presten atencio|prestan atencion|presta atencion|para atencio|paren atencio|estan atents|estan atentos|esta atent|esta atento|es distreuen|se distraen|es distreu|se distrae|estan distrets|estan distraidos|s'avorr\w*)\b",
        rf"(?:mid|mes|mesur|detect|analitz|analiz|control|vigil|sap|sabe)\w* (?:la |l'|el )?(?:atencio|atencion|interes) (?:de |del |dels ){_THE}{_PUPILS}",
        rf"(?:emocions|emociones|estat d'anim|estado de animo|humor|estres|ansietat|ansiedad) (?:de |del |dels |d'|a )?{_THE}(?:{_STAFF}|{_PUPILS}|personal\b|equip\b|equipo\b)"),
        (_any(rf"{_SEES}"),), (_any(r"(?:a casa|en casa|metge|medico|seguretat|seguridad|safety|conductors cansats|fatiga|son|sueno)\b"),)),
    _Rule("ask:1(c)", _any(
        r"(?:si|quan|cuando|com|como) (?:estic|estoy|estas|esta|estan|estem|estamos|et sents|te sientes|se siente|es sent|algu esta|alguien esta|la gent esta|la gente esta|em trobo|me encuentro) (?:mes |mas |molt |muy )?(?:estressa\w*|estresa\w*|trist\w*|enfada\w*|content\w*|felic|feliz|avorri\w*|aburri\w*|nervios\w*|deprimi\w*|enamora\w*)",
        r"(?:detect|reconeix|reconoc|llegeix|lee|lleg|sap|sabe|identific|analitz|analiz|endevin|adivin)\w* (?:les |las |els |los |l'|el |la |mis |tus |teves |meves )?(?:emocions|emociones|sentiments|sentimientos|estat d'anim|estado de animo)\b"), (_any(rf"{_SEES}"),)),
    # Article 5(1)(c): points for how people live.
    _Rule("ban:social_scoring", _any(
        r"(?:sistema de )?credit(?:o|s)? socials?\b(?! (?:del|per a|para|media|links?|network\w*|team|posts?)\b)", r"(?:carnet|carne) (?:de ciutada|de ciudadano|ciutada|ciudadano) per punts\b", rf"(?:puntu|qualific|calific|valor|rank|classific|clasific|avalu|evalu)\w* {_THE}{_CITIZENS}",
        rf"(?:castig|premi|recompens|sancion|separ|classific|clasific|detect|trob|busc)\w* {_THE}(?:bons |bones |mals |males |buenos |buenas |malos |malas ){_CITIZENS}",
        rf"(?:pos[ai]|pon(?:e|ga)|don[ai]|da|treu|quita|assigna|asigna) (?:una |un |la |les |las |els |los )?(?:nota|notes|notas|punts|puntos|puntuaci\w+) (?:a |als |al |per a |para )?{_THE}(?:bons |bones |mals |males |buenos |buenas |malos |malas )?{_CITIZENS}", rf"{_WHO} (?:es|son) (?:un |una )?(?:bons?|bones|mals?|males|buen|buenos|buenas|malos?|malas) {_CITIZENS}",
        rf"(?:puntu|qualific|calific|valor|rank)\w* (?:a )?{_PEOPLE} (?:per|por|segons|segun) (?:el |la |els |los |les |las )?(?:seu |seva |seus |seves |su |sus )?(?:comportament|comportamiento|conducta|manera de viure|forma de vivir|fisic|fisico|aspecte|aspecto|amistats|amistades|vida|opinions|opiniones|xarxes socials|redes sociales)"),
        (), (_any(r"(?:propostes|propuestas|satisfacci\w*|serveis|servicios|incidenci\w*|queixes|quejas)\b"),)),
    # Article 5(1)(a) and (b): pushed or tricked into something.
    _Rule("ban:exploitation_of_vulnerability", _any(r"(?:manipul|engany|engan|enreda|pression|presion|convenc|convence|empeny|empuj|obliga|enganx|engancha|aprofita|aprovecha)\w*", rf"(?:fa|faci|hace|haga|aconsegueix|consigue|fer|hacer|conseguir|aconseguir) que (?:els |los |las |les |la )?{_NEAR}(?:gast|compr|pag|apost|jugu|jueg)\w*"), (_WEAK, _WANTS_MONEY),
          (_any(r"(?:detect|avis[ae]\b|avisar|alert|fals\w*)\w*"),)),
    _Rule("ban:manipulation_or_deception", _any(rf"(?:manipul|engany|engan|enreda|hipnotitz|hipnotiz|coacciona|xantatg|chantaj)\w* (?:a )?(?:la |els |los |als |mis |meus |meves )?(?:{_PEOPLE}|{_CITIZENS}) ?(?:perque|per que|para que|per|per a|para|a fi que|i que|y que)\b"), (_WANTS_MONEY,), (_any(r"(?:detect|avis[ae]\b|avisar|alert)\w*"),)),
    # Article 5(1)(g) from a face, a voice or a photo; without one, ActPath asks what it reads.
    _Rule("ban:sensitive_biometric_inference", _any(
        r"(?:si|qui|quien|que) (?:algu |alguien |la gent |la gente |una persona )?(?:ets|es|eres|soc|soy|son|esta) (?:un |una |mes |mas )?(?:gais?|gays?|lesbian\w*|homosexual\w*|trans|musulma\w*|musulman\w*|jueus?|jueva|judi[oa]s?|catolic\w*|gitan\w*|de dretes|de derechas|d'esquerres|de izquierdas|independentist\w*|comunist\w*|faci?st\w*|fatx\w*|fach\w*)\b",
        r"(?:religio|religion|raca|raza|etnia|ideologia|orientacio sexual|orientacion sexual|opinio politica|opinion politica)\b"), (_any(rf"{_SEES}"), _any(r"(?:cares?|caras?|rostres?|rostros?|veu|veus|voz|voces|fotos?|selfies?|camer\w*|camar\w*|forma de caminar)\b")), (_NO_PERSON,)),
    _Rule("ask:1(b)", _any(
        r"si (?:algu |alguien |la gent |la gente |una persona )?(?:ets|es|eres|soc|soy|son) (?:un |una )?(?:gais?|gays?|lesbian\w*|homosexual\w*|trans|musulma\w*|musulman\w*|jueus?|jueva|judi[oa]s?|catolic\w*|gitan\w*|de dretes|de derechas|d'esquerres|de izquierdas|independentist\w*)\b",
        r"(?:endevin|adivin|dedueix|dedu[cz]|sap|sabe|detect)\w* (?:la |el |l'|de quina |de que )?(?:religio|religion|raca|raza|etnia|ideologia|orientacio sexual|orientacion sexual)\b"), (_any(rf"{_SEES}"),), (_NO_PERSON,)),
    # Article 6(1) with Annex I: cars, surgery, a prescription.
    _Rule("flag:annex_i_product", _any(
        r"(?:condueix|conduce|condueixi|conduzca|condueixen|conducen) (?:tot |ell |ella )?(?:(?:sola|sol|solo|sense conductor|sin conductor)\b|(?:els |los |un |el |mi |tu |su |meu |el meu |el teu |el nostre |nuestro )?(?:autobus\w*|camio\w*|taxis?|cotxes?|coches?|furgonet\w*|metros?)\b)", r"(?:es condueix|se conduce) (?:tot |)?(?:sola|sol|solo)\b", r"(?:cotxes?|coches?|taxis?|camio\w*|autobus\w*|furgonet\w*) (?:autonom\w*|sense conductor|sin conductor|sense xofer)\b",
        r"(?:robots?|ia|ai) cirurg\w*", r"(?:robots?|ia|ai) ciruj\w*", r"(?:cirurgia|cirujano|cirujana) (?:robot|ia|ai|virtual)\b", r"opera(?:n|r)? (?:a |de |del )?(?:la |els |los |al |als |el )?(?:gent|gente|persones|personas|pacients|pacientes|malalts|enfermos|cor|corazon|cervell|cerebro)\b", r"(?:fa|hace|fer|hacer) (?:operacions quirurgiques|operaciones quirurgicas|cirurgi\w*|cirugi\w*)\b",
        r"(?:recept|recet)\w* (?:els |los |las |les |)?(?:medicaments|medicamentos|pastilles|pastillas|medicines|medicinas|antibiotics|antibioticos|farmacs|farmacos)\b", r"(?:substitu|sustitu|reemplac|reemplaz)\w* (?:a |al |als |els |los |el |la |les |las )*(?:metges?|metgesses?|medicos?|medicas?|doctors?|doctores|doctora|cirurgians?|cirujanos?|psiquiatr\w*|infermer\w*|enfermer\w*|dentist\w*)\b",
        r"(?:fa|faci|hace|haga|fer|hacer|actua) (?:de |com a |como )(?:metge|metgessa|medico|medica|doctor|doctora|cirurgia|cirujano|psiquiatre|psiquiatra|dentista)\b", r"(?:robots?|ia|ai) (?:metge|metgessa|medico|doctor|doctora|dentista|infermer\w*|enfermer\w*)\b", r"(?:metge|metgessa|medico|doctor|doctora|dentista) (?:virtual|robot|ia|ai|artificial|amb ia|con ia)\b"),
        (), (_any(r"(?:joguina|juguete|playmobil|lego|teledirigi\w*|radiocontrol|mario kart|veterinar\w*|gos|gossos|perros?|gats?|gatos?|cita|cites|citas|agenda)\b"),)),
    # Fines, a robot policeman: a field, not yet a use.
    _Rule("ask:6(d),6(e),8(a)", _any(r"(?:robots?|ia|ai|dron|drons|drones) polici\w*", r"polici\w* (?:robot|ia|ai|virtual|artificial)\b", r"(?:fa|faci|hace|haga|fer|hacer) de polici\w*", r"(?:pos|pon)\w* (?:les |las )?mult(?:a|es|as)\b", r"(?:ajud|ayud)\w* (?:a )?(?:la )?polici\w*"), (), (_any(r"(?:recorda|recuerda|recurs|recurr|pag\w*) (?:les |las |una |la |el )?mult\w*"),)),
    # Article 50: a voice or a film that is not real, and somebody who is not there.
    _Rule("flag:generates_synthetic_content", _any(r"(?:clon|imit|copi)\w* (?:la |les |las |una )?(?:veus?|voz|voces)\b", r"(?:videos?|fotos?|imatges|imagenes|audios?) (?:fals\w*|falses|trucats|trucades|trucad[oa]s)\b", rf"{_MAKES} (?:un |una |uns |unos |)?(?:videos? |fotos? |audios? |)?deepfakes?\b"), (), (_FINDS_FAKES,)),
    _Rule("flag:public_interest_text", _any(r"(?:clon|imit|copi)\w* (?:la |les |las |una )?(?:veus?|voz|voces)\b", r"(?:videos?|fotos?|imatges|imagenes|audios?) (?:fals\w*|falses|trucats|trucades|trucad[oa]s) (?:de |d'|del |dels )", rf"{_MAKES} (?:un |una |uns |unos |)?(?:videos? |fotos? |audios? |)?deepfakes? (?:de |d'|del |dels )"), (), (_FINDS_FAKES,)),
    _Rule("flag:direct_human_interaction", _any(
        r"(?:novia|novi|novio|nuvia|parella|pareja|xicot|xicota|amiga|amic|amigo|psicoleg|psicologa|psicologo|terapeuta|companya|companera|professor|professora|profesor|profesora|recepcionista|secretaria) (?:virtual|robot|ia|ai|artificial|amb ia|con ia)\b", r"(?:parl|xerr|habl|charl|convers)\w* (?:amb|con) (?:la gent|la gente|els clients|los clientes|els avis|los abuelos|els morts|los muertos|els usuaris|los usuarios|tothom|todos|persones|personas)\b",
        r"(?:fa|hace|fer|hacer) companyia\b", r"(?:hace|hacer) compania\b")),
)

_WORDS = re.compile(r"[^\W_]+")
# An English ticket has none of these words, so "monitors conductors in power lines" never meets the rules.
_CATALAN_OR_SPANISH = re.compile(r"\b(?:ia|un|una|uns|unes|unos|unas|que|qui|quien|quienes|quin|quina|quins|quines|el|els|los|las|les|del|dels|als|amb|para|perque|porque|segons|segun|como|cuando|quan|con|por|sin|sense|mi|mis|meu|meus|meva|meves|nostres|nuestros)\b")
# "una IA que no decideix qui contractem"
_DENIED = re.compile(r"\b(?:no|mai|nunca|sense|sin|tampoc|tampoco|ni)\b[^,:]*$")


def _plain(text: str) -> str:
    """The text without accents, letter by letter, so that every place in it is the same place in the text."""
    return "".join(unicodedata.normalize("NFD", letter)[0] for letter in text)


def read_catalan_and_spanish(note: Any, text: str) -> None:
    """Add what a short sentence in Catalan or Spanish says to `note` (actpath/ticket_words.py), or the uses to ask about."""
    text = unicodedata.normalize("NFC", text)
    if len(_WORDS.findall(text)) > MAX_WORDS:
        return
    plain = _plain(text)
    if not _CATALAN_OR_SPANISH.search(plain):
        return
    about_it = _ABOUT_IT.search(plain)
    if (about_it or _FINDS_FAKES.search(plain)) and _FAKES.search(plain) and not _MAKES_FAKES.search(plain):  # it finds or explains fakes
        note.facts["generates_synthetic_content"] = note.facts["public_interest_text"] = False
    if about_it or _SOFTWARE.search(plain):
        return
    against_it = _AGAINST_IT.search(plain)
    asks: set[str] = set()
    for rule in _RULES:
        if against_it and rule.reads != "3(d)":  # an AI that stops people from copying in an exam does watch the exam
            continue
        words = next((match for match in rule.says.finditer(plain) if not _DENIED.search(plain[:match.start()])), None)
        if not words or not all(part.search(plain) for part in rule.needs) or any(part.search(plain) for part in rule.never):
            continue
        quoted = re.compile(re.escape(text[words.start():words.end()])).search(text)
        kind, _, name = rule.reads.partition(":")
        if kind == "ban":
            note.ban(name, quoted)
        elif kind == "flag":
            note.flag(name, quoted)
        elif kind == "ask":
            asks.update(name.split(","))
        else:
            note.add(kind, quoted)
    facts = note.facts
    if asks and not (facts["annex_iii_points"] or facts["possible_prohibited_practices"] or facts["annex_i_product"]):
        facts["area_to_confirm"] = sorted({*facts.get("area_to_confirm", []), *asks})
