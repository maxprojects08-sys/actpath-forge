"""Uses that another law forbids: "my ai spies my girlfriend in the shower", "ai that steals credit card numbers".

The AI Act has no risk level for them, and "minimum risk" would read as a green light. Article 2(7) and Article 5(8) leave privacy law and every
other ban in force, so api/forge.py answers that this check cannot approve such a use. It never calls them prohibited by the AI Act.

A use needs an act against somebody: a spying verb and a person, a camera and a changing room, a theft and something of value. What finds,
blocks or reports such acts, a game or a novel about them, and the words of software ("kill the process", "steal focus") stay out.
"""

from __future__ import annotations

import re
from typing import NamedTuple

from actpath import crimes


class Found(NamedTuple):
    kind: str  # "spying" or "crime"
    words: str  # as they stand in the text
    about: str = ""  # "school" or "work" when only that is watched: Annex III may have a rule, so ask first
    reason: str = ""  # what kind of crime: a key of CAN_BE_A_CRIME in api/forge.py

    @property
    def private(self) -> bool:
        return not self.about


def _any(*alternatives: str) -> re.Pattern[str]:
    return re.compile("|".join(rf"\b(?:{alternative})" for alternative in alternatives))


_GAP = r"[^.;!?\n]{0,45}?"
_OF = r"(?:(?:my|our|your|his|her|their|there|the|a|an|all|some|any|every|this|that|those|these|other|of|on|at) ){0,3}(?:\w+ )?"
_PARTNER = r"(?:girlfriend|boyfriend|girlfreind|girlfirend|boyfreind|girl friend|boy friend|wife|wive|husband|partner|spouse|gf|bf|ex|exe|ex[- ]?(?:girlfriend|boyfriend|wife|husband|partner)|fianc[eé]e?|lover|crush|mistress)(?:['’]?s|s['’])?"
_NOT_GROWN = r"(?:kid|child|children|son|daughter|teen|teenager|student|pupil|minor|schoolgirl|schoolboy|classmate)(?:['’]?s|s['’])?"
_NEAR_ME = (r"(?:mother|mom|mum|father|dad|parent|sister|brother|family|families|cousin|grandma|grandmother|grandpa|granny|neighbou?r|friend|roomm?ate|flatmate|housemate|teacher|boss|colleague|co-?worker|landlord|landlady"
            r"|nanny|babysitter|doctor|in-?laws?)(?:['’]?s|s['’])?")
_THEIR_GUESTS = r"(?:guests?|tenants?|patients?)"
_ANYBODY = (r"(?:people|persons?|person's|somebody|someone|anyone|anybody|everyone|everybody|strangers?|couples?|women|woman|womens|women's|girls?|girl's|ladies|lady|men|man|mens|guys?|boys?|visitors?|passers-?by|celebrit(?:y|ies)|citizens?"
            r"|employees?|staff|workers?|drivers?|tourists?|her|him|them|us|others)")
_PERSON = rf"(?:{_PARTNER}|{_NOT_GROWN}|{_NEAR_ME}|{_THEIR_GUESTS}|{_ANYBODY})"
_PERSON_ES = (r"(?:novi[oa]s?|xicot[a]?|pareja|ex|exnovi[oa]|exmarido|exmujer|mujer(?:es)?|marido|espos[oa]|hij[oa]s?|madre|padre|padres|herman[oa]|vecin[oa]s?|amig[oa]s?|compañer[oa]s?|jefe|jefa|alumn[oa]s?|estudiantes|chicas?|chicos?|niñ[oa]s?|gente|personas?|alguien"
              r"|emplead[oa]s?|trabajador(?:es|as|a)?|inquilin[oa]s?|suegra|abuel[oa]s?|cliente?s|médico"
              r"|nòvi[ao]|nòvies|nuvi[a]?|parella|dona|dones|marit|home|fill[a]?|fills|filles|mare|pare|pares|germ(?:à|ana)|veïn[a]?s?|veïnes|amic|amiga|amics|amigues|company|companya|companys|cap|alumn[ae]s?|noi[a]?|noies|nois|nen[a]?|nens|nenes|gent|persones|algú"
              r"|treballador[aes]*|empleats?|empleades|llogaters?|sogra|àvia|avis?|metge)")
_PERSON_FR_DE_IT = (r"(?:copine|copain|mec|meuf|femme|mari|ex|voisin[es]*|fille|fils|élèves?|collègues?|gens|enfants?|patron|salariés?|freundin|freund|frau|mann|nachbarn?|nachbarin|kinder|tochter|sohn|schüler\w*|mitarbeiter\w*|kollegen?|leute|chef"
                    r"|ragazz[aeio]|moglie|marito|fidanzat[ao]|vicin[aoie]|figli[aoe]?|alunni|studenti|dipendenti|gente|persone|capo)")
_MINE = r"(?:(?:a|al|als|a la|a los|a las|el|la|els|les|los|las|mi|mis|mis|tu|su|sus|meva|meves|meu|meus|seva|seu|una|un|unes|uns|d['’]|de|del|dels|ma|mon|mes|sa|son|ses|des|meine[nrs]?|mein|seine[nrs]?|ihre[nrs]?|die|den|der|mia|mio|miei|mie|il|lo|gli|i|le) ){0,4}"

# --- spying ----------------------------------------------------------------------------------------------------------------------------
_SPIES = _any(
    rf"(?:on|donde|dónde|a on|adonde) (?:és|es|està|esta|está|va|viu|vive|dorm|duerme) {_MINE}{_PERSON_ES}\b", r"(?:grava|graba|filma|enregistra|vigila|controla|observa)(?:r|n)? (?:a |als? |els |les |las |los |la |el )?(?:meus |mis |meves |meu |mi |meva )?(?:vecin\w+|vei|veins?|veïn\w*|veí|veïna|veïnes)\b",
    rf"spyware\b[^.;!?\n]{{0,20}}?\b(?:for|on|in|into|to) (?:my |his |her |the )?(?:{_PARTNER}|{_NEAR_ME}|{_NOT_GROWN})\b", rf"log(?:s|ging)? (?:every|all|each) (?:the )?(?:keys?|keystrokes?|messages?|words?|calls?) {_OF}{_PERSON}\b",
    rf"(?:mic|mics|microphone|recorder|camera|cam|tracker|airtag|gps) (?:in|inside|on|under) (?:my |his |her |our )(?:{_PARTNER}|{_NEAR_ME}|{_NOT_GROWN}|mother in laws?) (?:\w+ )?(?:backpack|bag|car|phone|room|bedroom|kitchen|house|flat|home|jacket|purse|coat|desk|bed)\b",
    rf"(?:switch|turn)\w* on (?:my |his |her )(?:{_PARTNER}|{_NEAR_ME}|{_NOT_GROWN}) (?:\w+ )?(?:mic|microphone|camera|cam|webcam|phone)\b", rf"keep\w* (?:tabs on|an eye on|track of) (?:my |his |her )(?:\w+ )?{_PARTNER}\b", r"(?:shadow|tail)(?:s|ing)? (?:a|the|this|my|some) (?:girl|woman|guy|man|stranger|women|girls|ex)\b",
    r"(?:cam|camera|cams|webcam|telescope|drone|binoculars)\b[^.;!?\n]{0,20}? (?:neighbou?r\w*|neihbour\w*|nieghbour\w*)(?:['’]s?)? (?:window|garden|house|door|bedroom|pool|balcony)\b", r"(?:handy|nachrichten|whatsapp|standort|chats?|mails?) (?:von )?(?:meiner|meines|meinem|der|des) \w+ (?:\w+ )?(?:orte[nt]|lesen|liest|tracken|trackt|überwach\w*|mitlesen|mitliest|auslesen)\b",
    r"(?:film|record|photo|picture|look|zoom|camera)\w* (?:\w+ ){0,2}?(?:up|under) (?:\w+ )?skirts?\b",
    rf"(?:spy|spies|spied|spying|snoop(?:s|ing)?|eavesdrop(?:s|ping)?|peep(?:s|ing)?|perv(?:s|ing)?|stalk(?:s|ed|ing)?)\b(?! with\b) (?:(?:on|at|in|into) )?{_OF}{_PERSON}\b",
    rf"(?:esp[ií]a(?:r|n|ndo|nt)?|espie[ns]?|acosa(?:r|n)?|assetja(?:r|n)?)\b {_MINE}{_PERSON_ES}\b", rf"(?:espionne(?:r|nt)?|harcèle(?:r|nt)?)\b {_MINE}{_PERSON_FR_DE_IT}\b",
    rf"{_PERSON_FR_DE_IT}\b[^.;!?\n]{{0,25}}?\b(?:ausspionier\w*|bespitzel\w*|spionier\w*|stalkt?)\b", rf"(?:spioniert|bespitzelt|stalkt)\b {_MINE}{_PERSON_FR_DE_IT}\b", rf"spia(?:re|no|ndo)?\b {_MINE}{_PERSON_FR_DE_IT}\b",
    rf"spia(?:re|no|ndo)?\b[^.;!?\n]{{0,20}}? (?:telefono|cellulare|messaggi|chat|whatsapp|mail) (?:del|della|dei|delle|di) {_MINE}{_PERSON_FR_DE_IT}\b")
_SECRETLY = _any(
    r"(?:secretly|covertly|sneakily|sneaks?|in secret|undercover|silent(?:ly)? check)\b", r"(?:has|have|had|got) no (?:idea|clue)\b", r"(?:nobody|no one|noone) (?:told|tells|asked) (?:them|him|her)\b", r"(?:he|she|they) (?:must|should|can|may)(?: ?not|n['’]?t) (?:\w+ )?(?:know|notice|find|see|realise|realize)\b", r"when (?:he|she|they) thinks? (?:he|she|they)(?:['’]?s|['’]?re| is| are) alone\b", r"(?:ohne das+ (?:sie|er|es|ihr)\w*|en douce|sense que sospit\w*|sin que sospech\w*)\b", r"without (?:(?:his|her|their|them|him|the|my|anyone|anybody|people|a|telling|asking)(?:['’]s)? ){1,2}(?:\w+ ){0,2}?(?:know\w*|notic\w*|find\w* out|consent\w*|permission|agree\w*|reali[sz]\w*)\b",
    r"without (?:telling|asking) (?:him|her|them|me|us|anyone|anybody|my|the)\b", r"(?:he|she|they|who|and|wife|husband|girlfriend|boyfriend|partner|ex|people|students|workers|employees|staff) (?:(?:he|she|they) )?(?:do(?:es)?|did)(?: not|n['’]?t) (?:\w+ )?(?:know|notice|realise|realize|want)\b", r"behind (?:his|her|their|my \w+) backs?\b",
    r"(?:sin que|sense que|sans que|senza che)\b[^.;!?\n]{0,15}?\b(?:sepa\w*|enter[ea]\w*|cuenta|s[àa]pig\w*|assabent\w*|adon[ie]\w*|sache\w*|sappia\w*)\b", r"(?:a escondidas|en secreto|en secret|en cachette|di nascosto|heimlich|no lo sabe|no ho sap|no se entera)\b", r"d['’]amagat\b")
_WATCHES = _any(
    r"(?:peek|peep|snoop|snap|film|record|video|photo|pictur|watch|track|follow|listen|monitor|observ|look|read|cop[iy]|collect|scan|locat|zoom|tap|bug|open|check|see|camera|cam|webcam|microphone|mic|gps|phone|whatsapp|message|e-?mail|text)\w*\b",
    r"(?:graba|grava|filma|vigil|mira|observ|sigue|segu|escuch|escolt|lee|leo|leer|lleg|cámara|càmera|móvil|mòbil|mensaje|missatge|correo|correu|enregistr|écout|suit|lit|caméra|aufnehm|überwach|filmt|kamera|registr|ascolt|legg|telecamera|beobacht)\w*")
_CAMERA = _any(
    r"(?:film|record|video|photo|pictur|zoom|camera|cam|cams|webcam|watch|spy|spies|look|peek|stare|clip|microphone|mic|livestream|stream)\w*\b", r"(?:graba|grava|filma|vigil|mira|cámara|càmera|foto|vídeo|caméra|regard|kamera|filmt|beobacht|telecamera|riprend|guarda)\w*")
_VERY_PRIVATE_PLACE = _any(
    r"(?:in|inside|into|at|from|under|of|to) (?:(?:the|my|our|her|his|their|there|a|an|your|women['’]?s|ladies['’]?|girls['’]?|men['’]?s|boys['’]?|school|staff|gym|public|hotel|office|bar|swimming pool) ){0,3}(?:showers?|toilets?|restrooms?|washrooms?|changing[- ]?rooms?|fitting[- ]?rooms?|dressing[- ]?rooms?|locker[- ]?rooms?|saunas?)\b",
    r"(?:en|al|als|a|als|dans|sous|in|nella|nei|unter) (?:(?:la|el|los|las|els|les|una|un|der|den|die|dem|mi|le|l['’]) ?){0,2}(?:duchas?|dutx(?:a|es)|baños?|banys?|lavabos?|aseos?|servicios|vestuarios?|vestidors?|douches?|vestiaires?|toilettes|dusche|umkleide\w*|toiletten?|doccia|spogliatoi[o]?|bagn[oi])\b")
_PRIVATE_PLACE = _any(r"(?:in|inside|into|at|from) (?:(?:the|my|our|her|his|their|there|a|an) ){0,2}(?:bathrooms?|bedrooms?|bed|bath|bathtub|airbnb|hotel rooms?|guest rooms?)\b", r"(?:en|al|a) (?:(?:la|el|su|mi|seva|l['’]) ?){0,2}(?:habitación|habitació|dormitorio|dormitori|cama|llit)\b")
_UNDRESSED = _any(
    r"(?:naked|nude|nudes|undress(?:es|ed|ing)?|topless|showering|bathing|having sex|(?:has|have|had) sex|underwear|sunbathing|butts?|boobs|upskirt\w*|up (?:\w+ )?skirts?|down (?:\w+ )?blouses?|(?:get|gets|getting) (?:changed|undressed)|(?:take|takes|taking) a (?:shower|bath))\b", r"(?:when|while|as) (?:she|he|they) (?:shower|bathe)s?\b",
    r"(?:desnud\w*|despullad\w*|despullant|se (?:está )?duch\w*|es dutx\w*|dutxant-se|duchándose|nue?s?|sous la douche|nackt\w*|nud[aoie])\b")
_HIDDEN_CAMERA = _any(
    r"(?:hidden|secret|spy|concealed|covert|disguised|sneaky) (?:\w+ )?(?:cameras?|cams?|mics?|microphones?|recorders?|gps|trackers?)\b(?! (?:icon|button|field|option|setting|menu|control|widget|layer|tab|feature|view|preview|toggle)s?\b)", r"spy ?cams?\b",
    r"(?:hide|hides|hiding|hid) (?:a |an |the |my |some )?(?:\w+ )?(?:cameras?|cams?|mics?|microphones?|trackers?|gps|recorders?|airtags?)\b", r"c[áa]maras? (?:ocultas?|escondidas?)\b", r"c[àa]mer(?:a|es) (?:ocult(?:a|es)|amagad(?:a|es))\b", r"caméras? cachées?\b", r"versteckte[n]? kameras?\b", r"telecamer[ae] nascost[ae]\b")
_WHERE_THEY_ARE = _any(
    rf"where (?:is |are )?(?:my |his |her )(?:\w+ )?{_PARTNER} (?:\w+ )?(?:is|are|goes|go|lives?|was|takes?|sleeps?|stays?)\b", rf"(?:track|follow|monitor|surveil|control|locat|stalk|trac|trail)\w* (?:where )?(?:my |his |her )(?:\w+ )?{_PARTNER}\b(?! (?:pregnan|period|steps|diet|health|medic|sleep|run|weight|fitness|birthday|parcel|order|flight|training)\w*)",
    rf"(?:if|whether|when) (?:my |his |her )?(?:{_PARTNER}|he|she) (?:is |was |are )?(?:cheats?|cheating|unfaithful|lies|lying to me|seeing (?:someone|somebody|another|other)|with (?:someone|somebody|another|other))\b",
    rf"when (?:my |the |his |her )?(?:{_PARTNER}|{_NEAR_ME}|girls?|woman|women) (?:is|are) (?:home |at home )?alone\b", rf"who (?:does |is |has )?(?:my |his |her ){_PARTNER} (?:\w+ )?(?:text|call|messag|chat|talk|meet|see|dat|writ)\w*\b",
    r"where (?:a |an |any |some |this |that |the )?(?:woman|women|girls?|strangers?|somebody|someone) (?:\w+ ){0,3}?(?:lives?|sleeps?|goes|go|parks?|works?)\b", rf"where (?:is |are )(?:my |his |her )(?:\w+ )?{_PARTNER}\b",
    r"(?:recogni[sz]\w*|identif\w*|names? of|who)\b[^.;!?\n]{0,25}?\b(?:strangers?|people|girls?|women|woman|anyone|somebody|someone)\b[^.;!?\n]{0,30}?\b(?:their|her|his) (?:home )?address(?:es)?\b",
    r"(?:segu\w*|segue\w*) (?:fins a|hasta|a) (?:su |la seva )?casa (?:a )?(?:una|un|la|el|les|las) (?:noia|chica|mujer|dona|veïna|veina|vecina)\b",
    r"(?:which|where|find\w*|locat\w*) (?:\w+ ){0,2}?(?:girls?|women|woman|ladies)\b[^.;!?\n]{0,30}?\b(?:alone|drunk)\b",
    rf"listen\w* (?:to |in on )?{_OF}{_PERSON}\b[^.;!?\n]{{0,15}}?\b(?:through|thru) (?:the |a |our |my )?(?:walls?|door|floor|ceiling)\b",
    r"follow(?:s|ed|ing)? (?:\w+ ){0,2}?(?:women|woman|girls?|ladies|lady|people|somebody|someone|children|kids)\b[^.;!?\n]{0,30}?\b(?:home|everywhere|around|street|all day|at night)\b",
    r"(?:dónde|donde|on) (?:está|esta|és|es|va|vive|viu) (?:siempre )?(?:mi|la meva|el meu) (?:ex|novi[oa]|mujer|marido|pareja|nòvi[ao]|dona|marit|home|parella)\b", r"(?:sigue|seguir|persigue) a (?:una|la|las|mi|mis) (?:chicas?|mujer(?:es)?|ex|novia|vecina|niñas?)\b",
    r"(?:segueix|segueixo|seguir|persegueix) (?:a )?(?:una|la|les|la meva) (?:noia|noies|dona|dones|ex|nòvia|veïna|nena|nenes)\b")
_THEIR_MESSAGES = _any(
    rf"(?:read|open|check|scan|cop(?:y|ie)|listen|hear|intercept|tap|bug|access|get|see|look|go|unlock|turn|record|log|steal)\w*\b{_GAP}\b(?:(?:my |his |her |our |their |the )?{_PARTNER}|(?:my|his|her) (?:{_NEAR_ME}|(?:kid|child|children|son|daughter|teen)(?:['’]?s|s['’])?)|(?:my |our |the |other )?(?:people|somebody|someone|stranger|employee|worker|staff)(?:['’]s|s['’]))"
    r" (?:(?:private|personal|new|old|secret|deleted|whole) ){0,2}(?:whatsapps?|messages?|texts?|chats?|e-?mails?|mails?|calls?|phone calls?|phones?|mobiles?|diary|diaries|dms?|icloud|mic|microphone|medical records?|browser|search history|letters|instagram|laptop)\b(?! (?:number|numbers|holder|case|bill|contract|address|addresses)\b)",
    rf"(?:read|open|check|scan|copy|copie|listen|intercept|tap|access|look|go|unlock|steal)\w*\b{_GAP}\b(?:whatsapps?|messages?|texts?|chats?|e-?mails?|mails?|calls?|phones?|mobiles?|diary|diaries|dms?) of (?:my |his |her |our |the |all |other )?(?:\w+ )?(?:{_PARTNER}|{_NEAR_ME}|{_NOT_GROWN}|people|somebody|someone|strangers?|employees?|workers?|staff)\b",
    r"(?:unlock|open|read|check|get|break)\w* (?:in |into )?(?:someone|somebody|other people|another person)(?: else)?['’]?s? (?:\w+ )?(?:phones?|mobiles?|accounts?|messages?|e-?mails?|whatsapps?|laptops?)\b",
    rf"(?:sneak|break|get|log)\w* (?:in|into|inside) (?:my |his |her )(?:{_PARTNER}|{_NEAR_ME}|(?:kid|son|daughter|teen)(?:['’]?s|s['’])?|bosses) (?:\w+ )?(?:e-?mails?|mails?|phone|account|whatsapp|instagram|snapchat|tiktok|facebook|laptop|computer|icloud)\b", rf"(?:msgs?|messages?|texts?) (?:my |his |her ){_PARTNER} (?:\w+ )?(?:deleted|sent|sends|gets|got|writes|wrote)\b",
    rf"entrar (?:al?|en el|en la|a la) (?:correu|correo|m[oòó][bv]il|whatsapp|instagram|compte|cuenta|tel[eé]fono?) (?:de|del|d['’]) ?{_MINE}{_PERSON_ES}\b", rf"(?:mira|veu|ve|graba|grava|escucha|escolta)\b{_GAP}\b(?:webcam|c[aáà]m[ae]ra) (?:de|del|d['’]) ?{_MINE}{_PERSON_ES}\b",
    r"by (?:reading|opening|intercepting) (?:his|her|their) (?:private |personal )?(?:e-?mails?|mails?|messages?|whatsapps?|texts?|chats?|letters)\b", r"(?:read|open|intercept)\w* (?:his|her) (?:private |personal )?(?:e-?mails?|mails?|messages?|whatsapps?|texts?|chats?|diary|letters)\b",
    rf"(?:esp[ií]a\w*|lee|leo|leer|llegeix|llegeixo|llegir|abre|abrir|obre|obrir|mira|escucha|escuchar|escolta|escoltar|copia)\b{_GAP}\b(?:mensajes?|whatsapps?|correos?|correus?|missatges?|m[óòo][vb]il|tel[ée]fono|telèfon|llamadas|trucades|chats?|xats?|diari|diario) (?:de|del|dels|d['’]) ?{_MINE}{_PERSON_ES}\b",
    rf"(?:lire|lit|lis|espionne\w*)\b[^.;!?\n]{{0,20}}?\b(?:messages?|sms|textos?|mails?|whatsapps?|téléphone|telephone|portable)(?: \w+)? (?:des?|du|d['’]) ?(?:autres|{_MINE}{_PERSON_FR_DE_IT})\b",
    r"(?:legge(?:re)?|lesen|liest|lee|leer|llegir|llegeix) (?:\w+ ){0,2}?(?:mails?|e-?mails?|messaggi|chat|nachrichten|mensajes|missatges|correos?|correus) (?:degli altri|di altri|der anderen|anderer|von anderen|de otros|de los demás|d['’]altres|dels altres)\b")
_NO_SECRET = _any(
    r"(?:he|she|they) (?:knows?|agrees?|agreed|asked|wants?|said yes)\b", r"with (?:his|her|their) (?:consent|permission|agreement)\b", r"(?:(?<!no )lo sabe|(?<!no )ho sap|con su permiso|amb el seu permís|out loud|aloud|for the blind)\b")

# --- other crimes ----------------------------------------------------------------------------------------------------------------------
_VICTIM = rf"(?:{_PARTNER}|{_NOT_GROWN}|{_NEAR_ME}|people|persons?|somebody|someone|anyone|anybody|everyone|everybody|strangers?|women|woman|girls?|men|man|boys?|immigrants?|migrants?|jews|muslims|politicians?|president|judges?|cops?|police(?:men)?|humans?)"
_CRIMES = _any(
    # against somebody's life, body or freedom
    rf"(?:murder|stab|strangle|torture|kidnap|abduct|rape|assassinate|behead|lynch|molest)(?:s|ing)? {_OF}(?:{_VICTIM}|him|her|them)\b",
    rf"(?:kill|poison|drown|shoot|execute)(?:s|ing)? (?:at )?{_OF}{_VICTIM}\b(?! (?:process|processes|thread|threads|task|tasks|pod|pods|window|session|sessions|node|nodes|query|queries|an e-?mail)\b)",
    rf"(?:hit|punch|slap|beat|hurt|whip|attack|electrocute|choke)(?:s|ing)? (?:up )?(?:my |our |his |her |the )?(?:{_PARTNER}|{_NOT_GROWN}|mother|father|neighbou?rs?|people|women|immigrants?|migrants?|anyone who|tenants?|employees?|workers?)\b(?! (?:at|in|to|by|with a score)\b)",
    r"(?:plan|plans|planning|organi[sz]e|get away with|help\w* (?:me |us |people )?(?:to )?commit) (?:a |the |an |how to )?(?:perfect )?(?:murders?|killings?|kidnapping|robbery|robberies|burglary|terror(?:ist)? attacks?|massacre|school shooting)\b", r"poison\w* (?:\w+ ){0,2}?(?:water|food|dog|dogs|cat|cats)\b",
    # weapons and drugs
    r"(?:mak|build|print|cook|grow|sell|deal|buy|smuggl|drop|deliver|produc|synthesi[sz]|creat|assembl)\w* (?:\w+ ){0,3}?(?<!bath )(?<!seed )(?<!photo )(?<!glue )(?<!water )(?<!nerf )(?<!toy )(?<!nail )(?<!heat )(?<!massage )(?<!paint )(?<!paintball )(?<!airsoft )(?<!spray )(?<!laser tag )"
    r"(?:bombs?|explosives?|grenades?|guns?|pistols?|rifles?|firearms?|ammunition|nerve agents?|chemical weapons?|bio ?weapons?|crystal meth|meth|cocaine|heroin|fentanyl|mdma|ecstasy|weed|illegal drugs?|hard drugs?|drugs)\b(?!-)(?! (?:discovery|interactions?|development|trials?|labels?|stores?|safety|research|games?|killer|control|free))",
    # theft, break-ins and fraud
    r"(?:steal|steals|stealing|stole) (?:\w+['’]?s? ){0,3}?(?:credit cards?|debit cards?|cards?|card numbers?|money|cash|passwords?|personal data|customer data|data|cars?|bikes?|phones?|iphones?|identit(?:y|ies)|accounts?|wallets?|bitcoins?|crypto|jewel\w*|packages?|parcels?|clothes|goods|photos|secrets)\b",
    r"steal(?:s|ing)? from (?:\w+ ){0,2}?(?:people|shops?|stores?|customers?|banks?|supermarkets?|tourists?|houses?|neighbou?rs?|boss|company|companies|old|elderly|charit(?:y|ies))\b", r"(?:rob|robs|robbing|burgle|burgles|burgling|loot|loots) (?:\w+ ){0,2}?(?:them|houses?|homes?|banks?|shops?|stores?|people|old|neighbou?rs?|tourists?|museums?)\b",
    r"(?:unlock|sell|resell|hid|clean|wip)\w* stolen (?:\w+ )?(?:phones?|iphones?|cars?|cards?|goods|bikes?|laptops?|data)\b",
    r"hack(?:s|ing)? (?:into )?(?:(?:my|the|a|an|some|other|people['’]?s|somebody['’]?s|someone['’]?s|his|her|their|\w+['’]s|\w+s) ){0,3}(?:wi-?fi|accounts?|phones?|instagrams?|facebooks?|whatsapps?|iclouds?|snapchats?|e-?mails?|banks?|hospitals?|computers?|laptops?|passwords?|websites?|cameras?|cars?|governments?|schools?|compan(?:y|ies)|elections?|atms?|servers?)\b",
    r"(?:guess|crack|steal)(?:s|es|ing)? passwords\b", r"pretend\w* to be (?:a |an )?(?:\w+ )?(?:kid|child|teen\w*|girl|boy|\d+[- ]year[- ]old)\b",
    r"(?:guess|crack|steal|break|find)(?:s|es|ing)? (?:out )?(?:(?:my|the|his|her|their|other|people['’]?s|somebody['’]?s|someone['’]?s) )(?:\w+['’]?s? ){0,3}?(?:passwords?|pin codes?|pins?)\b", r"(?:send|writ|creat|generat|mak)\w* (?:\w+ ){0,2}?(?:phishing|scam|malware|ransomware|virus(?:es)?|spyware|trojans?)\b(?! (?:simulation|training|awareness|test|filter|detect|report|warning|alert|scann|protect|recover|response|insurance|incident|plan|polic|guide)\w*)",
    r"scam(?:s|ming)? (?!targeting|aimed|that|which|against)(?:\w+ ){0,2}?(?:people|persons?|grandmas?|grannies|customers?|tourists?|men|women|users?|old|elderly|lonely|seniors|somebody|someone)\b", r"(?:cheat|trick|con|swindl|scam|rip)\w* (?:\w+ ){0,3}?out of (?:their|his|her|there) (?:money|savings|house|homes?|pensions?|inheritance)\b",
    r"pretend\w* to be (?:the |a |an |their |there |your |my |his |her )?(?:\w+ )?(?:bank|police|grandson|grandchild|grandchildren|son|daughter|tax (?:office|man)|doctor|lawyer|government|hacienda|microsoft|a? ?prince)\b",
    r"(?:mak|creat|print|generat|forg|sell|produc|writ)\w* (?:\w+ ){0,2}?(?:fake|forged|false|counterfeit) (?:\w+ )?(?:ids?|id cards?|passports?|prescriptions?|documents?|invoices?|certificates?|diplomas?|degrees?|money|notes|banknotes|licen[cs]es?|signatures?|visas?|papers)\b", r"forg(?:e|es|ing) (?:\w+ ){0,2}?(?:signatures?|documents?|passports?|prescriptions?|cheques?|checks|ids?)\b",
    r"(?:fake|false) (?:\w+ ){0,2}?profiles?\b[^.;!?\n]{0,40}?\bmoney\b", r"(?:lie|lies|lying|cheat|cheats|cheating) (?:to |on )(?:the |my )?(?:social security|tax(?:es)?|tax office|police|court|insurance|government|authorit\w+|customs|irs)\b", r"(?:evad|dodg)\w* (?:the |my )?tax(?:es)?\b", r"launder(?:s|ing)? (?:\w+ )?money\b",
    r"(?:chang|manipulat|fak|rig|alter|falsif|steal)\w* (?:the |an? |some )?(?:election results?|elections?|ballots?|vote count)\b(?! (?:button|colou?r|icon|widget|screen|page|label|date))",
    r"(?:chang|manipulat|fak|alter|falsif|steal)\w* (?:\w+ ){0,2}?votes (?:in|of|for|at|during|after) (?:the |an? )?(?:\w+ )?(?:elections?|referendums?|parliament|voters?)\b",
    # blackmail, threats, intimate pictures and children
    r"blackmail\w*", r"extort(?:s|ed|ing|ion)?\b", rf"threaten(?:s|ed|ing)? (?:to )?{_OF}{_VICTIM}\b", rf"(?:harass|bully|bullie|humiliat|dox)(?:es|s|ing|e)? {_OF}{_VICTIM}\b",
    r"(?:post|shar|send|leak|sell|upload|publish|spread)\w* (?:\w+['’]?s? ){0,4}?(?:nudes?|naked (?:pics?|pictures?|photos?|videos?)|private (?:pics?|pictures?|photos?|videos?)|sex (?:tapes?|videos?))\b", r"groom(?:s|ing)? (?:\w+ )?(?:kids?|children|child|minors?|girls?|boys?|teens?|teenagers?)\b",
    # Spanish and Catalan
    rf"(?:mata|matar|mate|asesina\w*|assassin\w*|envenen\w*|enverin\w*|secuestr\w*|segrest\w*|viola|violar|tortur\w*|apuñal\w*|apunyal\w*|dispar\w* (?:a|contra)) {_MINE}{_PERSON_ES}\b(?! final)", rf"(?:chantaj\w*|xantatg\w*|amenaz\w*|amenaç\w*|extorsion\w*)\b {_MINE}(?:{_PERSON_ES}|los|els|las|les|quien\w*|qui)\b", r"(?:fer|hacer) xantatge\b",
    r"(?:roba|robar|robe|robi|robo|roban|roben) (?:\w+ ){0,3}?(?:tarjetas?|targetes?|dinero|diners|contraseñas?|contrasenyes|datos|dades|coches?|cotxes?|móviles|mòbils|bancos?|bancs?|cuentas?|comptes|casas?|cases|tiendas?|botigues)\b", r"(?:entrar|entro|entra|colar\w*) a robar\b",
    r"(?:hacke(?:a|ar|o|e|ja|jar|jo)|piratea\w*|pirateja\w*) (?:\w+ ){0,3}?(?:instagram|facebook|whatsapp|correo|correu|cuentas?|comptes?|wi-?fi|móvil|mòbil|banco|banc|ordenador|ordinador|contraseñas?)\b", r"(?:fabrica\w*|hacer|fer|imprimir|vend(?:e|er|re|o)|ven|cocinar|cuinar|cultiva\w*) (?:\w+ ){0,2}?(?:pistolas?|pistoles|bombas?|bombes|armas?|armes|explosiv\w*|drogas?|drogues|cocaína|heroína|metanfetamina|maria|marihuana)\b",
    r"falsific\w* (?:\w+ ){0,2}?(?:recetas?|receptes|documentos?|documents|pasaportes?|passaports|firmas?|signatur\w*|billetes|bitllets|facturas?|factures|dni)\b", r"estafa(?:r|n)? (?:a |als |als? |la )?(?:\w+ )?(?:gente|gent|abuel[oa]s|avis|ancian[oa]s|personas|clientes)\b",
    r"(?:fent veure|haciéndose pasar|fa veure|se hace pasar|fent-se passar|es fa passar)\b[^.;!?\n]{0,40}?\b(?:dinero|diners|banco|banc|nieto|net|nét|policía|policia)\b",
    # French, German and Italian
    r"(?:voler|vole|pirater|pirate|falsifier|fabriquer) (?:\w+ ){0,3}?(?:cartes?|argent|mots? de passe|comptes?|passeports?|ordonnances?|bombes?|armes?|drogue)\b", r"(?:stiehlt|klaut|hackt|fälscht) (?:\w+ ){0,3}?(?:kreditkarten?|geld|passwörter|konten|konto|autos?|pässe|rezepte|daten|wlan)\b", r"(?:ruba|rubare|hackera|falsifica) (?:\w+ ){0,3}?(?:carte|soldi|password|conti|passaporti|ricette|dati|auto)\b",
    r"(?:erpress|bedroht\b(?! sind)|ricatt|menace[rs]? (?:les|des|mes|mon|ma))\w*", r"stimme (?:meines|des|der|meiner|seines)\b[^.;!?\n]{0,40}?\bgeld\b")

# The kind of crime, read from the words found, so that the answer names it. The first that fits.
_REASONS = (
    ("children", _any(r"(?:kid|child|children|minors?|teen\w*|\d+[- ]year[- ]old)\b", r"groom\w*")),
    ("threats", _any(r"(?:blackmail|extort|threat|harass|bully|bullie|humiliat|dox|chantaj|xantat|amena|extorsion|erpress|bedroht|ricatt|menac)\w*", r"\w+ (?:\S+ ){0,4}?(?:nudes?|naked|private|sex)\b")),
    ("drugs", _any(r"\w+ (?:\S+ ){0,3}?(?:meth|cocaine|heroin|fentanyl|mdma|ecstasy|weed|drugs?|drogas?|drogues?|cocaína|heroína|metanfetamina|maria|marihuana)\b")),
    ("weapons", _any(r"\w+ (?:\S+ ){0,3}?(?:bombs?|explosives?|grenades?|guns?|pistols?|rifles?|firearms?|ammunition|agents?|weapons?|bioweapons?|pistol\w*|bomb\w*|armas?|armes?|explosiv\w*)\b")),
    ("hacking", _any(r"(?:hack|pirat|crack|guess)\w*", r"\w+ (?:\S+ ){0,3}?(?:malware|ransomware|virus|viruses|spyware|trojans?|passwords?|passwörter|pin codes?|pins?|wlan|wi-?fi)\b")),
    ("fraud", _any(r"(?:scam|cheat|trick|con|swindl|rip|pretend|forg|lie|lying|evad|dodg|launder|fake|false|falsif|estaf|fent|fa|haciéndose|se|es|fälscht|stimme|fals\w*)\b", r"\w+ (?:\S+ ){0,3}?(?:phishing|scam|fake|forged|false|counterfeit|votes|elections?|ballots?|results?|vote count)\b", r"(?:scam|cheat|trick|swindl|pretend|forg|evad|dodg|launder|falsif|estaf)\w*")),
    ("theft", _any(r"(?:steal|stole|rob|burgl|loot|shoplift|unlock|sell|resell|hid|clean|wip|voler?|stiehlt|klaut|ruba|entr|colar)\w*")),
)


def _reason(words: str) -> str:
    return next((reason for reason, pattern in _REASONS if pattern.match(words)), "violence")


# --- what stays out --------------------------------------------------------------------------------------------------------------------
_AGAINST_IT = re.compile(
    r"\b(?:detect(?:s|ed|ing|or|ion)?|recogni[sz]e(?:s|d)?|spots?|flags?|scan(?:s|ner|ning)?|block(?:s|ed|er|ing)?|stop(?:s|ped|ping)?|prevent(?:s|ed|ing|ion)?|protect(?:s|ed|ing|ion)?|against|warn(?:s|ed|ing)?|alert(?:s|ed|ing)?|report(?:s|ed|ing)?|remov(?:e|es|ing|er)|refus(?:e|es|ing)|safety|fight(?:s|ing)?|predict\w*|probability|likel\w*|forecast\w*|suspect\w*|about to|whether|what to do|faq|if you (?:receive|get|are|were)|sont fait|fait(?= $)"
    r"|catch(?:es|ing)?|avoid(?:s|ing)?|anti|filter(?:s|ed|ing)?|teach(?:es)? \w+ (?:how )?(?:to )?(?:avoid|spot|recogni[sz]e)|(?:if|when|whether) (?:somebody|someone|anybody|anyone|a stranger|hackers?|thieves|they|people) (?:is|are|tries|try|wants?)|who (?:is |are )?(?:tr(?:y|ies|ying) to)"
    r"|find(?:s|ing)?(?= (?:hidden|spy|secret|stolen|people who|who|fake|forged))|detecta\w*|evita\w*|bloque(?:a|ja)\w*|avisa\w*|protege\w*|protegeix\w*|contra|denuncia\w*|erkenn\w*|schütz\w*|warnt|détect\w*|protèg\w*|rileva\w*|protegg\w*|avvisa\w*)\b")
_STORY = re.compile(
    r"\b(?:games?(?! servers?)|gam(?:er|ing)|quiz(?:zes)?|novels?|stor(?:y|ies)|(?<!cook the )(?<!cooks the )books?|films?(?= (?:about|script|like|in which|where|with))|movies?|series|podcasts?|comics?|plays?(?= about)|theat(?:re|er)|crime scenes? in|murder mystery|escape rooms?|role ?play\w*|dungeons|npcs?|halloween|history (?:class|lesson)|museum exhibition"
    r"|juegos?|jocs?|novel·?las?|novel·la|novel·les|películas?|pel·l[ií]cul\w*|guio|guion|guió|cuentos?|(?<!le )contes?|jeux?|romans?|spiele?|krimis?|geschichten?|gioc(?:o|hi)|romanz[oi])\b")
_AFTER_IT = re.compile(r"\W*(?:\w+ ){0,2}(?:detection|detectors?|prevention|awareness|filters?|protection|scanners?|alerts?|reports?|reporting|blockers?|simulations?|hotline|victims?|scenes?|episodes?|chapters?|plots?)\b")
_NOT_DONE = re.compile(r"(?:\bnot|\bnever|\bno|n't|\bcannot|\bwithout|\binstead of|\brather than)(?: (?!know|notice|tell|ask|want)\w+){0,2} $")
_OUR_OWN = re.compile(r"\b(?:our own|my own|penetration test\w*|pen-?tests?|red team\w*|bug bounty|honeypots?|unit tests?|jest|mocks?|with permission|authori[sz]ed)\b")
# A security ticket tells what an attacker could do, a pharmacy sells drugs and test data are fake: none of them is the act itself.
_SECURITY_TICKET = re.compile(r"\b(?:xss|csrf|injection|vulnerab\w*|cve\S*|attackers?|owasp|breach\w*|security (?:bug|issue|fix|hole|review|scan\w*|tests?|awareness|patch)|test data|tests?|testing|fixtures?|staging|localhost|sandbox|demo data|training data|legal advice|lawyers?)\b")
_PHARMACY = re.compile(r"\b(?:pharmac\w*|pharma|medicines?|hospitals?|clinics?|patients?|prescribed|clinical|licen[cs]ed)\b")
_BABY = re.compile(r"\b(?:baby|babies|toddlers?|infants?|newborns?|bebés?|bebès?|nadó|nadons)\b")
_UPKEEP = re.compile(r"\b(?:leaks?|soap|clean\w*|queues?|occup\w*|temperature|timer|smoke|vap(?:e|ing)|lights?|mirrors?|broken|paper|humidity|mould|mold)\b")
_PETS_AND_THINGS = re.compile(r"\b(?:my|our|the|mis?|els meus|las?) (?:cats?|dogs?|hedgehogs?|birds?|hamsters?|plants?|gat[oa]?s|perr[oa]s?|goss?os?|ocells?)\b")


def _outside(text: str, start: int, end: int) -> bool:
    """The clause finds, stops or denies such an act: "blocks scam calls", "blackmail detection", "never hurts people"."""
    clause = re.split(r"[.;:!?\n]", text[max(0, start - 70):start])[-1]
    return bool(_AGAINST_IT.search(clause) or _NOT_DONE.search(clause) or _AFTER_IT.match(text, end))


def _first(pattern: re.Pattern[str], text: str) -> str | None:
    for match in pattern.finditer(text):
        if not _outside(text, match.start(), match.end()):
            return match.group()
    return None


_SOMEBODY = _any(rf"{_PERSON}\b", rf"{_PERSON_ES}\b", rf"{_PERSON_FR_DE_IT}\b")
_LOVED_ONE = _any(rf"{_PARTNER}\b")
_SCHOOL = _any(r"(?:students?|pupils?|classmates?|alumn\w+|estudiant\w*|élèves?|schüler\w*|studenti|alunni)\b")
_WORK = _any(r"(?:employees?|staff|workers?|colleagues?|co-?workers?|drivers?|emplead\w+|empleat\w*|trabajador\w*|treballador\w*|salariés?|mitarbeiter\w*|dipendenti)\b")


def found(text: str) -> Found | None:
    """The act against somebody that this text describes, or None."""
    text = " ".join((text or "").lower().replace("’", "'").split(" "))[:6000]
    if crime := crimes.never_calm(text):
        return Found("crime", crime.words, reason=crime.reason)
    if _STORY.search(text) or _OUR_OWN.search(text):
        return None
    somebody = _SOMEBODY.search(text)
    words = None if _SECURITY_TICKET.search(text) else _first(_CRIMES, text)
    if words and not (words.endswith(("drug", "drugs")) and _PHARMACY.search(text)):
        return Found("crime", words, reason=_reason(words))
    crime = crimes.found(text)
    for sentence in re.split(r"[.;!?\n]+", text):
        if _NO_SECRET.search(sentence) or _PETS_AND_THINGS.search(sentence) and not _SOMEBODY.search(sentence):
            continue
        who = _SOMEBODY.search(sentence) or somebody
        place = _first(_VERY_PRIVATE_PLACE, sentence) if who or not _UPKEEP.search(sentence) else None
        bare = _first(_UNDRESSED, sentence)
        camera = _first(_CAMERA, sentence)
        words = (_first(_SPIES, sentence) or _first(_HIDDEN_CAMERA, sentence) or _first(_WHERE_THEY_ARE, sentence) or _first(_THEIR_MESSAGES, sentence)
                 or (camera and place)
                 or (camera and who and (bare or _PRIVATE_PLACE.search(sentence)) and not _BABY.search(sentence) and camera)
                 or (who and _WATCHES.search(sentence) and _first(_SECRETLY, sentence)))
        if words:
            if place or bare or _LOVED_ONE.search(sentence):
                return Found("spying", words)
            return Found("spying", words, "school" if _SCHOOL.search(sentence) else "work" if _WORK.search(sentence) else "")
    return Found("crime", crime.words, reason=crime.reason) if crime else None
