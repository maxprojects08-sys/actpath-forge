// Does a text sound like it describes an AI system? Word signs only: cheap, and nothing leaves the site for a routine
// ticket. Two mistakes to avoid: turning away a short title such as "CV screening", and asking the author of an
// ordinary ticket ("Automated request: update inventory") about their role under the AI Act. The panel always offers
// "Check anyway", so a miss costs one click.
//
// A broad word (model, agent, generate, translate, detect...) never counts alone. It counts when a system does the
// thinking ("ranks applicants", "learns when you are at home") or when it stands next to what the thinking is about.
// Texts are compared in lower case and without accents, so "currículums" is written "curriculums" here.
import { aiSignal } from './xray/terms.js';

/** a and b in one sentence, in either order, at most `gap` characters apart. */
const near = (a, b, gap = 60) => {
  const between = String.raw`\b[^.!?\n]{0,${gap}}\b`;
  return new RegExp(String.raw`\b(?:${a})${between}(?:${b})\b|\b(?:${b})${between}(?:${a})\b`);
};

// The text says it: AI, its techniques, its products.
const NAMED = [
  /\bai\b/, /\ba\.i\b/, /\bgen ?ai\b/, /artificial intelligence/, /machine[- ]learning/, /(?<!\d ?)\bml\b/, /deep learning/,
  /\bneural/, /\b[lsv]lms?\b/, /language models?/, /foundation models?/, /generative/, /computer vision/, /\bnlp\b/,
  /reinforcement learning/, /fine[- ]?tun(?:e|ed|es|ing)\b/, /training data/, /semantic search/, /algorithm/, /\bagentic\b/,
  /chat ?gpt/, /\bgpt\b/, /\bgpt-?\d/, /openai/, /anthropic/, /\bclaude\b/, /\bgemini\b/, /\bcopilot\b/, /\brovo\b/, /\bllama\b/,
  /\bmistral\b/, /deepseek/, /midjourney/, /stable diffusion/, /\bdall-?e\b/, /hugging ?face/, /\bwhisper\b/, /elevenlabs/,
  /\balexa\b/, /\bsiri\b/, /\bdeepl\b/, /tensorflow/, /pytorch/,
  /\b(?:trained|predictive|statistical|classification|scoring|recommendation|speech|vision|risk|multimodal|general[- ]purpose|big|large) models?\b/, /\btrain(?:s|ed|ing)? (?:a |an |our |own |big |large |new |\w+ ){0,3}models?\b/,
  /\bmodels? (?:that|which|to) (?:predict|forecast|decide|rank|score|detect|recogni|classif|estimat|generat|read)/,
  /\bmodel (?:decides|predicts|learns|ranks|scores|flags|suggests|thinks|sets)\b/, /\bby the model\b/, /\btrained on\b/,
];

// What only an AI system is or does, whoever uses it.
const BY_NATURE = [
  /(?<!\bdependa)bots?\b(?!\.txt)/, /deep ?fake/, /\b(?:nude|naked|undress\w*|nudif\w*)\b/, near('clon(?:e|es|ing)', 'voices?|singers?|narrator'),
  /\bvoice[- ](?:clon|synth|login|recogni|assistant|agent|authentic)/, /\bspeech[- ](?:to|recogni|synth)/, /\btext[- ]to[- ](?:speech|image|video|music)/,
  /transcri(?:be|bes|bing|ption)/, /\bsubtitles? (?:automatically|live)/, /\bfacial/, /\bface (?:recogni|match|scan|detect|id\b|login|verif|search|unlock)/,
  near('(?:the|same|every|each|any|their|your|ur|our|my|his|her|\\w+\'s?) faces?|faces|selfies?|mugshots?',
    'recogni\\w+|match\\w*|compar\\w+|same|identif\\w+|scans?|scanning|detect\\w*|search\\w*|database|blurs?|blurring|reads?|looks? at|watch\\w*|checks?|sorts?|extract\\w*|put|find out|works? out|estimat\\w+|classif\\w+|categori\\w+'),
  /selfie/, /mugshot/, /biometri/, /fingerprint (?:reader|scan|login|sensor|authentic|recogni|clock)/, near('fingerprints?', 'identif(?:y|ies)|clock in|match(?:es)?'),
  /\b(?:iris|retina|palm|vein) (?:scan|recogni)/, /voice ?print/, /\bgait\b/, /emotion/, /\bsentiment\b/, /lie detect|polygraph/,
  /(?:number|licen[cs]e) ?plate/, /\b(?:object|image|pattern|character|handwriting|speech|voice|speaker|target|plate|activity|gesture) recognition/, /\bocr\b/,
  near('cameras?|cams?|cctv|webcams?|body ?cams?|dash ?cams?|drones?|vision system|video feeds?|photos?|images?|x-?rays?|mammogra\\w+|mri|ct scans?',
    'detects|(?:to|can|will) detect|recogni[sz]es?|counts|estimates?|guess(?:es)?|identif(?:y|ies)|tracks|flags?|alerts|sorts|spots?|warns|reads|measures|catches|finds?|classif(?:y|ies)|tells (?:us|me|you|the)|beeps|pings|stops the|shoplift\\w*|autopilot'),
  /\bcameras (?:that |which |to )?(?:count|read|check|track|watch|detect|recogni[sz]e|estimate|spot|flag|match|compare|scan)\b/, /\be-?gates?\b/,
  /\bsmart (?:controller|signage|cameras?|cctv|thermostat|heating|repl\w+|search|routing|assistant|glasses|speaker|matching)\b/,
  near('voices?|phone calls?|customer calls?', 'listens? to|anger|angry|upset|stress\\w*|mood|lying|age|accent|political|checks its really'),
  near('bored|boredom|frustrat\\w+|stressed|anxious|nervous|angry|happy|engaged|drows\\w+|falling asleep|distracted|distress', 'webcams?|cameras?|sensors?|measures|gauges?|see if|spot|detect\\w*|infer|which (?:employees?|students?|people|customers?)'),
  /self[- ]driving/, /driverless/, /auto-?pilot/, /lane[- ]keeping/, /\bautonomous/, /\brobot(?:s|ic|ics)?\b(?!\.txt)/,
  near('targets?|weapons?|missiles?', 'recogni\\w+|autonom\\w+|defen[cs]e system'),
  near('talking|talks|chats', 'toys?|teddy|dolls?|avatars?|kids|children'),
  /\b(?:virtual|voice|writing|coding|shopping|digital|smart|personal|legal|research|meeting) assistants? (?:that|which|for|on|in|answers|helps)\b/,
  /\bassistants? (?:that|which|answers|books|writes|drafts|explains|suggests)\b/, /\b(?:virtual|voice|digital|coding|software) (?:assistant|agent)s?\b/,
  /\bagents? that (?!can|is|are|was|were|have|has|did)\w+s?\b/,
];

// A system that judges, predicts or writes. Third person on purpose: tickets are written as orders ("Summarise the
// notes", "Translate the page"), descriptions as statements ("summarises calls", "translates live").
const THINKING = [
  /\b(?:predicts?|predicting|predictive|prediction)\b/, /\b(?:recogni[sz]es|categori[sz]es|classifies|translates|summari[sz]es|recommends|infers|diagnoses|personali[sz]es|moderates|priorit[ie]+[sz]es|learns)\b/,
  /\bde[cs]ides (?:who|which|whether|if|on|how|what)\b/, /\bdetects\b/, /\b(?:classifier|summari[sz]er|recommender|recogni[sz]er)s?\b/,
  near('decid(?:e|es|ing)|deciding on|determin(?:e|es)|says who', 'customers?|applicants?|candidates?|students?|pupils?|patients?|famil(?:y|ies)|person|people|citizens?|claims?|loans?|asylum|benefits?|allowance|tenants?|employees?'),
  /\blearn(?:s|ing)? (?:from|when|your|my|the user|user)\b/, /\badapts to\b/, /\banaly[sz]es (?:the |their |your |our |each |all |every |incoming )?(?:customers?|videos?|images?|photos?|texts?|voices?|calls?|speech|faces?|behaviou?r|scans?|posts?)/,
  /\bsuggests (?!that\b|an? |there\b|it\b|this\b)/, /\bsuggest (?:tags|labels|products|repl(?:y|ies)|answers)\b/,
  // An order counts when it is about every incoming item: that is work for a system, not for a person.
  /\b(?:classify|categori[sz]e|summari[sz]e|label|route|triage|analy[sz]e|moderate|tag) (?:all |every |each |the |our )?(?:incoming|inbound|long|customer|support|user)\b/,
  /\bdetect (?:and \w+ )?(?:fake|fraud\w*|nudity|spam|duplicate|hate|abus\w+|anomal\w+|cheating|lies|who|illegal|toxic|people|objects?)\b/,
  /\b(?:system|software|tool|app|algorithm|computer|machine|plugin) (?:that |which )?(?:decides?|judges|determines)\b/,
  /\bforecasting\b/, /\bforecast\w* (?:of )?how (?:many|much)\b/, /\bsales forecasts? (?:for|by|per)\b/, near('forecasts?', 'demand|sales of|weather|prices?|load|traffic|footfall|electricity|energy|consumption|volumes?|orders|stock level\\w*|tomorrow\'?s?'),
  /\b(?:demand|weather|churn|load) forecasts?\b/, /\bchurn\b/, /anomal(?:y|ies)\b/, near('flags?|detect\\w*|spots?|alerts', 'unusual|suspicious|abnormal|fraud\\w*|look(?:s|ing)? away|cheat\\w*'),
  /\brecommendation (?:engine|system|algorithm|feed|widget)s?\b/, /\b(?:product|movie|film|music|song|playlist|content|personali[sz]ed|job|video|book|course|article) recommendations?\b/,
  /\brecommend (?:products|movies|films|music|songs|items|content|articles|jobs|courses|videos|books|similar|the best|the next)\b/,
  near('personali[sz]\\w+|targets?|targeting|targeted|tailored', 'ads?|adverts?|advertis\\w+|voters?|feeds?|offers?|messages?|lessons?|learning|playlists?|pricing|prices'),
  /\badvert(?:s|ising)? (?:targeting|optimi)/, /\bads? .{0,30}most likely to\b/, /dynamic pricing/, near('dynamic\\w*|automatic\\w*', 'prices?|pricing'),
  near('sorts|routes|tags|labels|groups|organi[sz]es', 'tickets?|e-?mails?|messages?|feedback|complaints?|requests?|calls?|photos?|pictures?|images?'),
  near('sort', 'feedback|complaints?|applications?|patients?', 30), /\bauto[- ]?(?:tag|sort|repl|categor|label|caption|classif|translat|summar|grad|approv|moderat|generat|schedul)/, /\bcode (?:autocomplete|completion)/,
  /\btranslation (?:app|tool|service|engine)\b/, /\b(?:image|video|speech|satellite|sentiment) analysis\b/, /\bdata extraction\b/, near('extract\\w*', 'from (?:\\w+ )?(?:pdfs?|scans?|invoices?|receipts?|images?|photos?)'),
  near('identifies|recogni\\w+', 'from (?:an? |the |their |his |her |your )?(?:pics?|pictures?|photos?|images?|sounds?|voices?|videos?)'),
  near('generat(?:e|es|ing|or|ors|ed)|creates?|creating|makes?|turns?|draws?', 'images? (?:from|of)|pictures? (?:from|of)|(?:realistic|synthetic|fake) (?:photos?|images?|videos?|voices?|voice ?overs?)|studio-quality|avatars?|songs?|music|artwork|photorealistic|(?:product|listing|item|job) descriptions?|blog posts?|social posts?|text prompts?|stories'),
  /\bgenerat\w+ new (?:photos?|images?|pictures?|videos?|voices?)\b/, near('drafts?|writes|rewrites|helps? (?:\\w+ ){0,3}write', 'repl(?:y|ies)|answers|e-?mails?|letters?|posts?|articles?|descriptions?|speeches|reasoning', 40),
  /\b(?:write|writes|written) nicer\b/, near('answers|replies to|responds to', 'questions?|customers?|e-?mails?|tickets?|calls?|citizens?|students?', 40),
  /\blive translat|\b(?:real[- ]time|machine|automatic|simultaneous) translat/, /\b(?:spell|grammar) ?check/, /plagiaris/, near('estimat(?:e|es|ing)', 'photos?|risk|how likely|likelihood|story points|age|damage'),
  near('risk|likelihood|likely|probability|chance', 'reoffend\\w*|re-?offend\\w*|new crime|defendants?|resign\\w*|victims?|attacked|drop(?:s|ping)? out'),
  /\broute (?:planning|optimi[sz]ation)/, near('plans|optimi[sz]es|finds the (?:best|fastest)', 'routes?|heating|energy|traffic|timetables?'), /\btry-?on\b/,
];

// The uses the Act lists (Article 5, Annex III), also when the text is only their name.
const LISTED_USES = [
  near('(?:cvs?|resumes|applicants?|candidates?|job applications?|incoming applications?)',
    'screen(?:s|ing|ed)|rank(?:s|ing|ed)?|scor(?:e|es|ing|ed)|shortlist\\w*|filter(?:s|ing|ed)?|sort(?:s|ing|ed)?|pars(?:e|es|ing|er)|match(?:es|ing)?|assess\\w*|pre-?select\\w*|reject(?:s|ing)?|best ones|pick (?:which|the)'),
  /\b(?:resume|cv) (?:screen(?:ing|er)|pars|rank|scor|filter|match|sort)/, /\bscreen (?:the |incoming |all |our )?(?:cvs?|resumes|applicants|candidates|job applications)\b/, near('applications', 'filter the|good ones|best ones', 90), near('video interviews?', 'scor\\w+|analy\\w+|rat(?:e|es|ing)'), near('schedul\\w+|interviews?', 'candidates? based on|interviews with candidates'),
  /\b(?:employee|worker|staff|driver|workplace|productivity) (?:monitoring|surveillance|tracking|scoring|profiling)\b/, near('monitors|tracks|watches|measures|keeps an eye on', 'employees?|workers?|staff|pickers?|drivers|couriers'), /keystrokes|mouse movement/,
  /\b(?:productivity|activity) (?:scores?|tracking)\b/, /\bmonitor (?:the )?(?:productivity|employees|workers)\b/, /\brates (?:how|tenants|drivers|employees|guests|sellers|call|people|users)\b/,
  near('low ratings?|trust ratings?', 'riders?|drivers?|tenants?|landlords?|slots|residents?|services|priority'),
  /\b(?:task|shift|job|work) allocation\b/, near('assign\\w*|allocat\\w+|distribut\\w+|gives?', '(?:based on|according to|by) (?:\\w+ ){0,3}(?:speed|performance|behaviou?r|ratings?|scores?|error rate)|whoever is closest', 90),
  near('promot(?:e|ed|ion|ions)|let go|dismiss\\w*|fire', 'decides|suggests which|tells managers|predicts|scores?'),
  /proct[oe]r/, /invigilat/, /placement test/, near('grad(?:e|es|ing)|marks|marking|scor(?:e|es|ing)|correct(?:s|ing)?', 'essays?|exams?|homework|assignments?|students?\'? (?:work|papers|answers)'),
  near('exams?|online tests?|remote tests?', 'webcams?|cameras?|supervis\\w+|look(?:s|ing) away|cheat\\w*'), near('school|university|college', 'decides|admissions?|predicts|(?:which|what) (?:pupils?|students?|kids|children)'),
  near('loans?|mortgages?|creditworth\\w*|credit(?! ?(?:cards? (?:not|declined|expired)|notes?|memos?))|spending limit', 'approv(?:al|e|es|ing)|refus\\w+|decid\\w+|decisions?|scor(?:e|es|ing)|risks?|eligib\\w+|reject\\w*|assess\\w*|borrow'),
  /credit ?worth/, near('insurance', 'pric(?:e|es|ing)|risks?|scor\\w+|underwrit\\w+|(?:calculate|sets?|estimate)\\w* (?:the )?premiums?|assess\\w*'), near('premiums?', 'calculat\\w+|sets|based on|driving style|smartwatch|health'),
  near('medical|patients?|hospital|emergency|er|clinical|symptoms?', 'triag\\w+|prioriti\\w+|by urgency|diagnos\\w+'), near('emergency calls?', 'prioriti\\w+|triag\\w+|dispatch\\w*|sort\\w*'),
  near('diagnos\\w+|detect\\w*|spots?|finds?|flags|reads', 'cancer|tumou?rs?|pneumonia|fractures?|diseases?|melanoma|skin|x-?rays?|ct scans?|brain bleeds?|medical images?'), /\bcancer screening\b/,
  near('welfare|(?:social|housing|unemployment|child|state|disability) (?:benefits?|housing|aid|allowances?|payments?|security)|child allowance|benefits? (?:claims?|agency|eligibility)|unemployment claims?', 'flag\\w*|lose|decid\\w+|eligib\\w+|qualif\\w+|fraud\\w*|reject\\w*|stops?|scor\\w+|assess\\w*|checks?'),
  /\basylum\b/, near('refugee|immigration|immigrants?|residence permits?|visa (?:applications?|files?)|migrants?|border', 'suggests|judges|believable|decid\\w+|assess\\w*|scor\\w+|sorts?|predict\\w*|risks?|identif\\w+|says who|likely|detect\\w*|lie|lying|deciding'),
  near('police|law enforcement|cops|investigators?|prosecutors?', 'predict\\w*|risks?|suspects?|faces?|profil\\w+|patrols?|hot ?spots?|evidence|how likely|recogni\\w+|watch ?list|scan'), /reoffend|recidiv|predictive polic/,
  near('evidence|witness\\w*', 'reliab\\w+|trustworth\\w+|credib\\w+|manipulated|authentic|criminal'), near('judges?|courts?|magistrates?|sentenc\\w+', 'precedents?|sentences?|rulings?|case law|drafts?|interpret\\w*|applying the law|law applies|suggests?|decisions? before'),
  /\bvoters?\b/, /subliminal/, near('hidden|hides|flash(?:es|ing)?', 'messages?|(?:in|into) (?:the )?videos?', 40), near('vulnerable (?:people|customers|users|children|persons|players)|older people|low incomes?|gambling|lonely|financial distress|mental illness|addict\\w*', 'spots?|identif\\w+|finds?|targets?|push\\w*|offers?|nudg\\w+|exploit\\w*'), /imperceptib/,
  /social (?:credit|scor)/, near('citizens?|residents?|inhabitants|every person', 'scor\\w+|points|ratings?|trust\\w*|behaviou?r'), near('political (?:views?|leanings?|affiliations?|opinions?)|religion|ethnicity|sexual orientation|gay', 'faces?|likely|voices?|faces?|photos?|infers?|guess\\w*|predict\\w*|recordings?|posts'),
  /safety component/, near('water supply|gas flow|gas supply|gas pipelines?|power grid|electricity grid|traffic lights?|traffic signals?', 'control(?:s|ling|ler)?|manag(?:e|es|ing|ement)|optimi\\w+|balanc\\w+|regulat\\w+'),
  /\b(?:lead|risk|fraud|trust|credit|reputation|propensity) scor(?:e|es|ing)\b/, /\bscor(?:es|ing) (?:leads|customers|applicants|candidates|tenants|suppliers|people|users)\b/, /\bscore (?:leads|customers|applicants|candidates|tenants|people)\b/,
  /(?<!\b(?:smoke|leak|fire|gas|motion|change|error|failure|virus|malware|conflict|cycle|deadlock|version|type|edge|auto|bug) )\bdetection\b/, /\bthreat detector/, /\bspam ?filter/, near('money laundering|aml|bank transfers?|transactions?', 'suspicious|flags?|detects?|fraud\\w*'),
  /\b(?:customer|user|behaviou?ral|criminal|psychological|personality) profiling\b/, /\bpersonality (?:traits?|tests?|scor|assess|profil)/, near('anonymi[sz]\\w+|clauses?', 'contracts?|court decisions?'),
];

// Automation with a judgement in it. "Automated request" and "automated update" stay ordinary tickets.
const AUTOMATED_JUDGEMENT = [
  near('automat(?:ic|ically|ed|es|e|ing|ion)', 'tagging|sorting|assigns|shifts|timetables?|filter (?:the|out)|dispatch\\w*|shuts|candidates?|applicants?|approv\\w+|reject\\w*|decid\\w+|decisions?|screen(?:s|ing)|rank(?:s|ing)?|scor(?:e|es|ing)|grad(?:e|es|ing)|shortlist\\w*|assess\\w*|evaluat\\w+|moderat\\w+|classif\\w+|categori\\w+|repl(?:y|ies)|answers?|responds?|translat\\w+|summari\\w+|recogni\\w+|detects?|identif\\w+|prioriti\\w+|captions?|personali\\w+|hir(?:e|es|ing)|driving|diagnos\\w+|triag\\w+|trad(?:es|ing)', 50),
];

// The same signs in Catalan, Spanish, French, German, Italian, Portuguese and Dutch.
const OTHER_LANGUAGES = [
  /\bia\b/, /\bki\b/, /intel·?li?gencia artificial/, /inteligencia artificial/, /intelligence artificielle/, /intelligenza artificiale/, /kunstliche?[nrs]? intelligenz/, /kunstmatige intelligentie/,
  /algoritm/, /aprendizaje automatico|aprenentatge automatic|apprentissage automatique|maschinelle[ns]? lernen|apprendimento automatico|aprendizado de maquina/,
  /modelo de lenguaje|model de llenguatge|modele de langage|modello linguistico|sprachmodell/, /\bmodelos? (?:que|predictivo|de prediccion)/, /(?:asistente|assistent|assistant|assistente) (?:virtual|virtuel|virtuale|vocal|vocale|de voz|de veu|inteligente|intel·ligent)|sprachassistent/,
  near('assistente|asistente|assistent|assistant', 'che|que|qui|der|die'), /\b(?:asile|asilo|asil|asyl\w*)\b/,
  near('automati(?:quement|camente|cament|sch\\w*|que|ca|co|c)', 'not(?:e|es|er)|corre\\w+|corrig\\w+|\\w*sortier\\w*|bewert\\w+|clasific\\w+|classific\\w+|class(?:e|er)|\\w*zusammenfass\\w+|resum\\w+|tradu\\w+|uberset\\w+|respon\\w+|contest\\w+|filtr\\w+|decid\\w+|puntua\\w+|aprob\\w+|rechaz\\w+|kandidat\\w+|candidat\\w+'),
  /(?:reconocimiento|reconeixement|reconnaissance|riconoscimento|reconhecimento) (?:facial|faciale|facciale|vocal|vocale|de voz|de veu|de caras|de cares|d'images?|de imagenes|d'imatges|emoci)/, /(?:gesichts|bild|sprach|stimm|ziel|emotions|objekt|muster)erkennung|gezichtsherkenning|gesichter/,
  /\b(?:reconoce|reconeix|reconnait|riconosce|erkennt|herkent)\b/, /emoci|emozion|emotion|gefuhl/, near('cvs?|curricul\\w+|candidat(?:o|a|os|as|s|ure|ures|i|en)|bewerb\\w+|aspirant(?:es|s)|lebenslauf\\w*', 'filtr\\w+|clasific\\w+|classific\\w+|orden\\w+|punt\\w+|selec\\w+|selez\\w+|evalu\\w+|avalu\\w+|trie|trier|tri|class(?:e|er|ement)|not(?:e|er|ation)|bewert\\w+|sortier\\w+|filter\\w*|valut\\w+|ranking|ranquing|preselec\\w+|vorauswahl|auswahl\\w*'),
  near('exam(?:en|enes|ens|s)|prufung\\w*|\\w*aufsicht|redaccion(?:es)?|redaccio(?:ns)?|deberes|deures|alumn\\w+|eleves?|etudiants?|estudiant\\w*|studierende\\w*|schuler\\w*|studenti|compiti|webcam', 'corrig\\w+|correg\\w+|puntua\\w*|nota final|notes? finales?|notas|noten\\w*|califica\\w*|qualifica\\w*|bewert\\w+|benot\\w+|schummel\\w*|vigila\\w*|surveill\\w*|valut\\w+|webcam'),
  /merito creditizio|solvencia|solvabilit|bonitats|kreditwurdig|kreditvergabe/, near('credito|credit|prestamos?|prestecs?|hipotec\\w+|mutuo|prets?|kredit\\w*', 'conced\\w+|aprob\\w+|aprov\\w+|approuv\\w+|genehmig\\w+|decid\\w+|entscheid\\w+|rechaz\\w+|rebutj\\w+|refus\\w+|riesgo|risc|risque|risiko|puntua\\w+|scoring'),
  near('ayudas?|ajudes?|ajuts?|aides?|aiuti|subsidi\\w*|subvenci\\w+|prestacion\\w*|sozialhilfe|sozialleistung\\w*|wohngeld', 'decid\\w+|decidir|conced\\w+|atorg\\w+|puntua\\w+|entscheid\\w+|attribu\\w+|limite'),
  near('ciudadan\\w+|ciutadan\\w+|citoyen\\w*|cittadin\\w+|burger\\w*|cidada\\w*', 'puntua\\w+|puntuacio|punts?|puntos|note|notation|punteggi\\w*|bewert\\w+|punkte|score|comporta\\w+|verhalten\\w*'), /sozialkredit/,
  near('polic\\w+|polizei\\w*|polizia', 'predi\\w+|riesgo|risc|risque|risiko|gesicht\\w*|fahndung\\w*|sospechos\\w+|sospitos\\w+'), /reincid|recidiv|fahndungsliste/, /votant|electeurs|\bwahler|elettori|eleitores/,
  near('autonom\\w*', 'coches?|cotxes?|vehic\\w+|voitures?|camion\\w*|dron\\w*|auto|fahrzeug\\w*|veicol\\w+'), /guida autonoma|conduccion? autonoma|conduite autonome|selbstfahrend/,
  /\bpredecir|\bpredir\b|\bpredire\b|\bvorhersag|\bprognos/, near('prevision\\w*|previsio\\w*|prevoir|prevedere|pronostic\\w*', 'demand\\w*|domanda|ventas|vendes|ventes|vendite|wetter|meteo|precios?|preus?|prix'),
  /recomendador|recomanador|sistema de recomenda|recommandations? (?:de|personnalis)|empfehlungs|raccomandazion/, /spam ?filter|filtro (?:de |anti)?-?spam|filtre (?:de |anti)?-?(?:spam|correu brossa)|antispam|correu brossa/,
  near('radiograf\\w+|radiograph\\w+|rontgen\\w*|mamograf\\w+|mammograf\\w+', 'detec\\w+|erkenn\\w+|diagnos\\w+|fractur\\w*'), near('clona\\w*|cloner|klon\\w+', 'voz|veu|voix|voce|stimme'),
  near('genera(?:r|t|tor|dor)?|generer|erzeug\\w+|erstell\\w+', 'imagen(?:es)?|imatges?|images?|immagini|bilder'), near('emplead\\w+|treballador\\w+|trabajador\\w+|salaries|employes|mitarbeiter\\w*|dipendent\\w+|lavorator\\w+', 'monitor\\w*|vigil\\w+|surveill\\w+|uberwach\\w+|rendimiento|rendiment|sorvegli\\w+'),
];

const SIGNS = [...NAMED, ...BY_NATURE, ...THINKING, ...LISTED_USES, ...AUTOMATED_JUDGEMENT, ...OTHER_LANGUAGES];

/** Lower case, straight apostrophes, no accents. */
const plain = (text) => String(text ?? '').toLowerCase().replace(/[’‘]/g, "'").normalize('NFD').replace(/\p{M}/gu, '');

// A bug report or a change to a program: pasted code, a stack trace, class and file names. Words mean something else
// there (worker threads, a release candidate, a data model). Letter case matters, so these read the original text.
const CODE = [
  /\{code|\{noformat|\{\{|```/, /^[ \t]*at [\w$.<>/]+\(/m, /\w\(\)/, /\wException\b/,
  /\b(?:[a-z]+|[A-Z][a-z]+)(?:[A-Z][a-z]+)+(?:\((?=\S)|\.(?!(?:com|org|net|io|ai|eu)\b)[a-z]\w*)/, /\b(?:[A-Z][a-z]+)+(?:Impl|Test|Factory|Handler|Service|Controller)\b/,
  /(?<!\b(?:node|vue|next|nuxt|react|express|three|d3))\.(?:js|ts)\b/i, /\w\.(?:java|py|cpp|cc|scala|go|rs|xml|ya?ml|rb|cs|gradle|proto)\b/i,
];
const CODE_WORDS = /\b(?:refactor\w*|stack ?trace|unit tests?|null pointer|segfault|deadlock|mutex|jvm|gradle|maven|backport\w*|jdbc|cve-\d+|javadoc|changelog|compil(?:e|er|ation)|classloader|serializ\w+)\b/gi;
const aboutCode = (text) => CODE.some((sign) => sign.test(text)) || new Set((text.match(CODE_WORDS) ?? []).map((w) => w.toLowerCase())).size > 1;

// "Detects" and "predicts" are everyday words in such a ticket; these are not.
const PLAIN_SIGNS = [...NAMED, ...BY_NATURE, ...LISTED_USES];

/**
 * True when the text sounds like it describes an AI system, or a use the AI Act regulates. One sign is enough, except
 * in a ticket about code: there the title must say so, or the first two sentences plainly, or three different signs.
 * What the backlog X-ray looks for is a sign too, so a panel never says "No AI system described" about its findings.
 */
export function mentionsAiSystem(text) {
  const all = String(text ?? '');
  const isIn = (part) => { const t = plain(part); return (sign) => sign.test(t); };
  if (!aboutCode(all)) return SIGNS.some(isIn(all)) || Boolean(aiSignal(all));
  const [title = '', ...sentences] = all.split(/(?<=[.!?])\s+|\n+/).filter((line) => line.trim());
  return SIGNS.some(isIn(title)) || PLAIN_SIGNS.some(isIn(sentences.slice(0, 2).join('\n'))) || SIGNS.filter(isIn(all)).length > 2;
}
