"""Software words that look like legal ones.

Work items are full of technical phrases whose words also name something the Act regulates: "worker threads", "Rovo
credits", "release candidate", "TLS termination", "cloud migration". Read as plain words they turn an ordinary ticket
into a high-risk verdict. This module replaces such phrases, and pasted code, with a neutral word before the rules read
the text. It only touches phrases with a clear technical meaning, so "assigns tasks to workers" or "credit score" stay.
"""

from __future__ import annotations

import re

# Pasted code and logs: Jira wiki blocks, Markdown fences, inline code, stack traces, links.
_CODE = re.compile(
    r"\{code[^{}\n]*\}.*?(?:\{code\}|\Z)|\{noformat[^{}\n]*\}.*?(?:\{noformat\}|\Z)|```.*?(?:```|\Z)|\{\{[^{}\n]*\}\}|`[^`\n]+`"
    r"|^[ \t]*(?:at[ \t]+[\w$.<>/]+\([^)\n]*\)|Caused by:[^\n]*)$|\bhttps?://[^\s|\]]+",
    re.IGNORECASE | re.DOTALL | re.MULTILINE)

_PHRASES: tuple[tuple[str, str], ...] = (
    # Workers that are processes.
    (r"\bworker[- ](?:threads?|nodes?|process(?:es)?|pools?|pods?|queues?|instances?|stacks?|containers?|groups?)\b", "process"),
    (r"\b(?:idle|gpu|cpu|python|node|node\.js|java|forked?|background|web|service|celery|sidekiq|queue|cluster|build|ci|render|"
     r"inference|training|async|cloudflare|edge|spark|kafka|separate|parallel|federated)[- ]workers?\b", "process"),
    # Credits that are units of use, not the credit scoring that an AI does.
    (r"\b(?:rovo|ai|usage|platform|cloud|api|compute|token|(?<!interest[- ])free|monthly|trial|prompt|model|automation|metered)[- ]credits?\b(?! (?:scor|risk|worth|histor|applic|check|card|bureau|rating|decision|approv|assess|eligib|limit|offer|union))", "units"),
    (r"\bcredits?[- ](?:usage|consumption|allocations?|balances?|quotas?|pools?|actions?|packs?)\b", "units"),
    (r"\bcredit cards? (?:numbers?|data|details|info\w*|fields?|payments?|transactions?|statements?|forms?|processing|expir\w*)\b", "card details"),
    # Microsoft Teams.
    (r"\b(?:microsoft|ms)[- ]?teams\b|\bteams (?:app|integration|interface|channels?|chats?|rest|api|tenant|bot)\b", "chat app"),
    # Candidates that are versions, keys or nodes.
    (r"\b(?:release|version|build|merge|index|key|match|duplicate)[- ]candidates?\b", "option"),
    (r"\bcandidates? (?:versions?|builds?|releases?|models?|racks?|keys?|index(?:es)?|nodes?|commits?|prompts?|branch(?:es)?)\b", "option"),
    # Resume as a verb.
    (r"\b(?:to|can|should|will|must|cannot|can't|not) resume\b(?! (?:screen|pars|review|rank|scor|filter|match|sort|upload)\w*)", "continue"),
    (r"\bresum(?:e|es|ed|ing) (?:(?:the (?:\w+ )?)?(?:session|training|job|sync|upload|download|build|work|stream|playback)|where|from|after)\b", "continue"),
    # Work that nobody is hired for: "synthetic voices instead of hiring voice actors".
    (r"\b(?:instead of|rather than|without|no need (?:to|for)) (?:hiring|hire|recruiting|recruit)\b", "without paying"),
    # Choosing something in a screen: "selection" also contains the letters of "election".
    (r"\b(?:tool|model|text|image|product|version|date|file|filter|field|row|column|list|option|multi|user|project|space|service|rule|dialect|theme|language)[- ]selections?\b", "choice"),
    (r"\bleader[- ]elections?\b", "leader choice"),
    (r"\bresume (?:button|link|icon|playback|option|action|state)\b", "continue"),
    # A portal is not the people who use it, and a screen reader screens nobody.
    (r"\b(?:staff|employee|student|education|customer|patient|hr)[- ](?:portal|intranet|login|log-?in|sign-?in|directory|home ?page|web ?site)\b", "portal"),
    (r"\bscreen[- ]?readers?\b", "accessibility tool"),
    # Contracts with suppliers, not with employees.
    (r"\bterminat\w+ (?:of )?(?:(?:the|our|a|this|old) )*(?:\w+ )?(?:contracts?|agreements?|subscriptions?|plans?) with (?:(?:our|the|a) )?(?:\w+ )?(?:provider|supplier|vendor|partner|agency|host\w*|company)\b", "end of a contract"),
    # Builds are promoted too.
    (r"\bpromot(?:e|es|ed|ing|ion of) (?:(?:the|a|this|our|each|latest|new|every) )*(?:build|release|version|image|artifact|deployment|branch|commit|container|package)s?\b", "publish"),
    # Moving data or systems.
    (r"\bmigration risks? (?:of|for|when) (?:moving|migrating|the move|\d+ projects)\b", "move"),
    (r"\b(?:cloud|data|database|server|schema|site|code|platform|tenant|account|app|system|project|workspace|content|storage|cluster)[- ]migrations?\b", "move"),
    (r"\bmigrations? (?:to|from) (?:the )?(?:cloud|server|data ?cent(?:er|re)|version|v?\d)\b|\bmigration (?:assistant|script|plan|job|path|guide)\b", "move"),
    (r"\b(?:hire|hiring) dates?\b|\bdates? of hire\b", "start date"),
    (r"\b(?:deactivat|disabl|hid|remov|delet|uninstall|switch\w* off|turn\w* off)\w* (?:(?:the|a|an|any|all|or|and|hide|disable|remove|delete|unused|out[- ]of[- ]the[- ]box|default|custom|built-in|rovo|ai|jira) )*agents?\b(?! (?:with (?:(?:the|a) )?(?:low|lowest|bad|worst|poor|few|fewest|highest)|who|whose)\b)", "remove ai tools"),
    # Computer vision is no curriculum vitae, unless somebody is looking for a job there.
    (r"\bcv (?:models?|pipelines?|algorithms?|engineers?|inference|libraries|library)\b(?![^.;]{0,120}\b(?:applicants?|candidates?|recruit\w*|hir(?:e|es|ing)|jobs?|applications?)\b)", "vision model"),
    # Crime fiction is no crime.
    (r"\b(?:true[- ])?crime (?:novels?|fiction|stor(?:y|ies)|books?|series|shows?|podcasts?|dramas?|thrillers?|games?)\b", "thriller"),
    (r"\b(?:ledger|journal|account) credits?\b|\bcredit (?:entr(?:y|ies)|transactions?|notes?|memos?)\b|\bdebits? (?:and|or|/) credits?\b|\bcredits? (?:and|or|/) debits?\b", "amount"),
    # Tests of software, and a "Benefits" heading.
    (r"\b(?:unit|integration|regression|smoke|e2e|end[- ]to[- ]end|a/b|flaky|failing|automated|manual)[- ]tests?\b|\btest (?:cases?|mode|suites?|plans?|data|runs?|env\w*|coverage|class(?:es)?)\b", "check"),
    (r"^[^\w\n]*(?:h[1-6]\.[^\S\n]*)?(?:expected |key |business |user |customer )?benefits[^\w\n]*$|\bbenefits? of (?:using |this )", "gains "),
    (r"\b(?:directory|ntfs|windows|table|pipe) junctions?\b", "link"),
    # Styles, clusters, hooks, connections.
    (r"\bborder[- ](?:radius|colou?r|width|style|box|left|right|top|bottom)\b", "edge"),
    (r"\badmission[- ](?:controllers?|webhooks?|plugins?)\b", "gatekeeper"),
    (r"\bfir(?:e|es|ed|ing) (?:(?:a|an|the|off|when|on|twice|once|multiple) )*(?:\w+ )?(?:webhooks?|events?|triggers?|alerts?|rules?|automations?|requests?|notifications?|callbacks?)\b", "send"),
    (r"\bterminat\w+ (?:(?:the|a|an|idle|unused|all|running|old) )*(?:sessions?|process(?:es)?|instances?|pods?|jobs?|connections?|threads?|containers?|nodes?|servers?)\b", "stop"),
    (r"\b(?:tls|ssl|session|rpc|process|connection|pod|abnormal)[- ]termination\b", "end"),
    (r"\b(?:race conditions?|data races?)\b", "timing bug"),
    (r"\b(?:stress|load)[- ]test\w*\b", "load check"),
    # A social credit score judges how people live. It is no credit from a bank.
    (r"(?<=\bsocial )credit[- ](?:scores?|scoring|ratings?|points?)\b", "credit"),
    # Everyday words with a second meaning: cracks in metal, a birthday, the staff canteen, a game, the breed of a dog, a summary in French.
    (r"\bstress (?:cracks?|fractures?|corrosion|relief)\b", "crack"),
    (r"\bhappy (?:birthdays?|hours?|numbers?|paths?|new year|christmas|holidays|endings?)\b", "greeting"),
    (r"\bstaff (?:canteen|part(?:y|ies)|lunch(?:es)?|parking)\b", "canteen"),
    (r"\b(?:power plants?|power grid|dams?|drivers?|workers?|judges?|police) (?:in|of) (?:our|the|a|an|my) (?:[\w-]+ ){0,2}?(?:video ?|board ?|computer )?games?\b", "game"),
    (r"\b(?:which|what) visas? (?:i|we) (?:need|want|should)\b", "which papers"),
    # Errands with a word that also names a regulated product or a workplace: a timetable, a bicycle part, an evacuation exercise, a poster.
    (r"\b(?:bus(?:es)?|trains?|trams?|metro|ferr(?:y|ies)|flights?) (?:times?|timetables?|tickets?|fares?|delays?|passes)\b", "timetable"),
    (r"\bstops? for (?:(?:our|my|the|a|one|two|three|\d+) )*(?:\w+ )?(?:vans?|trucks?|lorr(?:y|ies))\b", "stops for parcels"),
    (r"\b(?:brake )?(?:pads?|tyres?|tires?|parts|pumps?|chains?|racks?|covers?|bells?) for (?:my|our) (?:\w+ )?(?:bikes?|bicycles?|cars?|vans?|scooters?)\b", "parts"),
    (r"\bfire drills? (?:dates?|days?|times?|reminders?|plans?|calendar)\b(?: in the office(?: calendar)?)?", "meeting"),
    (r"\b(?:now|we are|we're) hiring (?:signs?|posters?|banners?|stickers?|boards?)\b", "poster"),
    (r"\b(?:sorts?|counts?|finds?|builds?|names?) (?:\w+ ){0,2}?lego (?:bricks?|pieces?|blocks?|sets?|parts?)\b", "tidies plastic"),
    # Looking for a medicine is research (Article 2(6)); a medical device is used on patients.
    (r"\b(?:discover|find|design|invent|develop)\w* (?:new|better|possible|promising) (?:\w+ )?(?:drugs?|medicines?|molecules?|antibiotics?|vaccines?|compounds?)\b(?: (?:for|against) (?:\w+ )?\w+)?", "studies molecules"),
    # More errands: hiring a van, a cheat sheet, the credits of a film, the case of a sentence, a screenshot, entry to a museum, scores of a match.
    (r"\bhir(?:e|es|ing) (?:a|an|the|some|one|two) (?:(?:cheap|small|big|good|nice|red|white|electric) )?(?:taxis?|cabs?|bikes?|bicycles?|vans?|cars?|boats?|scooters?|motorbikes?|venues?|halls?|tents?|costumes?|suits?|limos?|minibus(?:es)?|trailers?|kayaks?|canoes?|skis?)\b", "rent a thing"),
    (r"\bche[ae]t[- ]?sheets?\b", "summary"),
    (r"\b(?:film|movie|photo|picture|image|closing|opening|end) credits?\b|\bcredits? (?:the |to the )?(?:photographers?|authors?|artists?|painters?|musicians?|translators?)\b|\b(?:phone|mobile|calling) credits?\b", "names"),
    (r"\b(?:sentence|title|upper|lower|camel|snake) case\b|\b(?:this|that|each|every|one|the first|the last) sentence (?=(?:has|is|sounds|needs|with|in|of)\b)", "text "),
    (r"\bcopies? d['’]écrans?\b", "images"),
    (r"\bclass(?:es)? of (?:my|the|our) (?:code|program|script|app)\b", "module"),
    (r"\bfree admis+ion\b|\badmis+ion (?:days?|tickets?|fees?|prices?) (?:at|to|of|for|in) (?:(?:the|a|our) )?(?:museums?|zoos?|parks?|exhibitions?|galler(?:y|ies)|castles?)\b", "free entry"),
    (r"\blive scores?(?: of (?:the|a|every|each) (?:match(?:es)?|games?))?\b", "results"),
    (r"\bemergency contacts?\b", "phone numbers"),
    (r"\b(?:health|life|travel) insurance (?:cards?|explained)\b", "insurance leaflet"),
    (r"\bfir(?:e|es|ing) (?:(?:people|us|me|them|everyone|everybody|my team|the team|the crowd) up|up (?:the )?(?:people|crowd|team|grill|barbecue|oven))\b", "cheer"),
    (r"\bverdict on (?:these|this|my|our) (?!(?:\w+ )?(?:cases?|trials?|defendants?|accused|suspects?|crimes?|m[ae]n|wom[ae]n|persons?|people|client|clients)\b)\w+", "opinion"),
    (r"\bshut(?:s|ting)? down (?:my|our|the|all) (?:\w+ )?(?:laptops?|pcs?|computers?|phones?|tablets?|tvs?|consoles?|apps?|browsers?)\b", "switch off a screen"),
    (r"\bget(?:s|ting)? rid of (?:(?:the|my|all|old) )*(?:flies|ants|mice|rats|wasps|weeds|stains?|spam|ads|mou?ld|dust|rust|mosquitoe?s|bed ?bugs|cockroaches|moths|slugs|snails|smells?|duplicates?|clutter|hiccups)\b", "clean"),
    (r"\bkill(?:s|ing)? (?:\w+ )?(?:process(?:es)?|threads?|jobs|sessions?|tabs?|pods?|containers?|connections?|queries)\b", "stop"),
    (r"\bterminat\w+ (?:\w+ )?(?:contracts?|subscriptions?|leases?) (?:that|which|once they|after they|when they) (?:have |has |are )?expir\w*", "close papers"),
    (r"\braces? (?:d['’]une?|du|de (?:mon|ton|son|ma|votre|notre|cet?)) (?:chiens?|chiots?|chats?|cheval|animal|lapin)\b", "breed"),
    (r"\b(?:un|du|petit|court|bref) résumés?\b", "summary"),
    # A loan laptop is lent by the office and a mortgage page has a layout. "The loan form is rejected" may be a decision and stays.
    # "Loan tools that decide who is refused" are a lender's tools, and a loan module that rejects applicants decides on credit.
    (r"\bloans? (?:phones?|laptops?|projectors?|tablets?|monitors?|headsets?|bikes?|cars?)\b|\bloans? of (?:(?:the|a|an|our|this|one) )?(?:\w+ )?(?:phones?|laptops?|projectors?|tablets?|monitors?|cameras?|headsets?|devices?|equipment|books?|bikes?|cars?|tools?)\b", "borrowed thing"),
    (r"\b(?:loan|mortgage) (?:pages?|screens?|widgets?|modules?|tabs?|buttons?|menus?|endpoints?|banners?|icons?|calculators?|forms?)\b(?![^.;!?\n]{0,90}\b(?:reject|refus|approv|den(?:y|ies|ied)|declin|decid|scor|rank|rat(?:e|es|ing)|assess|eligib|creditworth|turn)\w*)"
     r"(?=[^.;!?\n]{0,60}\b(?:dark mode|log-?in|fonts?|layout|mobile|browser|css|typos?|url|load(?:s|ing)?|colou?rs?|align\w*|render\w*|responsive|crash\w*|broken|scroll\w*|overlap\w*|translat\w*|[45]0\d|footer|header)\b)", "finance page"),
    (r"\b(?:disease|illness|condition)s? (?:you|they|users?|he|she) (?:have |has |had )?(?:selected|chosen|picked|entered|typed|clicked)\b", "option"),
)
# Office words next to "HR", "employees" or "staff". Ranking, rating or choosing a thing judges nobody: "rate the answer",
# "help articles for employees", "sort HR documents". Only the verb is replaced, and only when the thing is nobody's work:
# "scores reports written by staff", "ranks the answers of candidates" and "the letters that applicants send" stay.
_PERSON = (r"(?:employees?|staff|workers?|workforce|colleagues?|members?|agents?|reps?|cashiers?|drivers?|couriers?|riders?|nurses?|pickers?|candidates?|applicants?|job ?seekers?|students?"
           r"|pupils?|kids?|child(?:ren)?|learners?|teachers?|patients?|customers?|people|persons?|borrowers?|tenants?|voters?|citizens?|residents?|migrants?|refugees?|suspects?|offenders?|victims?|witness(?:es)?|passengers?|travell?ers?|parents?|famil(?:y|ies)|households?|claimants?|doctors?|m[ae]n|wom[ae]n|girls?|boys?"
           r"|developers?|engineers?|who|whom|they|them|their|he|she|his|her)")
# The words between the verb and the thing. None of them may speak of somebody's work, studies, money or health.
_WHICH = (rf"(?:(?!(?:{_PERSON}|cvs?|resumes?|résumés?|applications?|motivation|cover|exams?|examination|essays?|homework|tests?|quiz\w*|interviews?|videos?|voices?|calls?|loans?|credit|insurance|benefits?|claims?|visas?|asylum|police"
          r"|emergency|medical|performance|productivity|work|works?|shifts?|attendance|behaviou?rs?|personality|personal|social|private|profiles?|crim\w*|courts?|legal|judicial|elections?|voting|political|jobs?|vacanc\w*|careers?|ads?|adverts?|hiring|recruit\w*|schools?|universit\w*|college|psycholog\w*|clinical|for|to|by|of|from|in|on|at|with|and|or"
          r"|if|when|that|which|so|than|then|while|because|until|as|are|is|was|were|be|have|has|had|gets?|got)\b)[\w']+[ -]+){0,5}?")
_NOBODYS = (rf"\b(?![\s-]+(?:(?!(?:for|to|in|into|on|with|and|when|if|so|before|after)\b|by how\b)[\w']+[\s-]+){{0,5}}?{_PERSON}\b"
             r"(?! (?:suggestion box|portal|intranet|app|handbook|newsletter|wiki|help ?desk|directory|survey)\b))")
_THING = (r"(?:faqs?|articles?|documents?|docs?|files?|folders?|pages?|results?|answers?|repl(?:y|ies)|responses?|suggestions?|recommendations?|summar(?:y|ies)|translations?|tickets?|issues?|bugs?|work items?|stor(?:y|ies)|epics?|backlog"
          r"|e-?mails?|spam|inbox(?:es)?|templates?|languages?|tones?|polic(?:y|ies)|letters?|newsletters?|notes?|prompts?|models?|vendors?|suppliers?|tools?|plugins?|apps?|features?|ideas?|topics?|links?|sources?|images?|icons?|colou?rs?"
          r"|themes?|layouts?|dashboards?|widgets?|reports?|charts?|pull requests?|commits?|builds?|releases?|versions?|components?|libraries|alerts?|notifications?|meetings?|rooms?|desks?|menus?|recipes?|slots?|dates?|times?|labels?|tags?"
          r"|categor(?:y|ies)|projects?|spaces?|boards?|forms?|surveys?|slides?|polls?|offers?|invoices?|receipts?|contracts?|licen[cs]es?|passwords?|photos?|podcasts?|laptops?|phones?|clarity|readability|wording|grammar|spelling|formatting|relevance)")
# Next to the verb a single thing makes one name of both: a "CV ranking model" or a "candidate score report" does judge people.
_THINGS = (r"(?:(?:meeting|phone|photo|file|page|document|ticket|issue|e-?mail|template|report|project|link|image|menu|note) )?(?:faqs|articles|documents|docs|files|folders|pages|results|answers|replies|responses|suggestions|recommendations|summaries|translations|tickets|issues|bugs|work items|stories|epics|e-?mails|spam|templates|languages|policies|letters"
           r"|newsletters|notes|prompts|vendors|suppliers|ideas|topics|links|sources|images|icons|colou?rs|themes|layouts|widgets|pull requests|commits|builds|releases|components|libraries|alerts|notifications|meetings|rooms|desks|menus|recipes"
           r"|slots|dates|times|labels|tags|categories|projects|spaces|boards|forms|slides|dashboards|charts|offers|invoices|receipts|contracts|licen[cs]es|passwords|photos|podcasts|laptops|phones|(?:training|product|help|demo) videos|(?:bug|error|crash|status|expense) reports)")
_NAMED = "".join(rf"(?<!\b{word} )" for word in ("a", "the", "their", "his", "her", "low", "high", "good", "bad", "poor", "average", "final", "cv", "candidate", "applicant", "employee", "staff", "worker", "driver", "agent", "student", "exam", "credit", "risk", "performance", "resume", "personality"))
_MACHINERY = (r"(?:machines?|printers?|sensors?|heating|servers?|services?|logs?|uptime|latency|builds?|pipelines?|deployments?|queues?|inbox(?:es)?|web ?sites?|prices?|stock|inventory|temperatures?|energy|power|equipment|costs?|tokens?|licen[cs]es?|traffic|networks?|apis?|databases?|disks?"
              r"|memory|backups?|errors?|alerts?|incidents?|slas?|weather|news|budgets?|metrics|models?|(?:performance|usage|quality|health|status) of (?:the |our |this )?(?:\w+ )?(?:models?|web ?sites?|apps?|services?|systems?|servers?|apis?|databases?|networks?|campaigns?|features?))")
_OFFICE_PHRASES: tuple[tuple[str, str], ...] = (
    (rf"{_NAMED}\b(?:rank(?:s|ed|ing)?|scor(?:e|es|ed|ing)|rat(?:e|es|ed|ing)|sort(?:s|ed|ing)?|filter(?:s|ed|ing)?|select(?:s|ed|ing)?|choos(?:e|es|ing)|chose|pick(?:s|ed|ing)?|evaluat(?:e|es|ed|ing)|assess(?:es|ed|ing)?"
     rf"|surfac(?:e|es|ed|ing)|prioriti[sz](?:e|es|ed|ing)|promot(?:e|es|ed|ing)|target(?:s|ed|ing)?)\b(?=[ -]+(?:{_THINGS}|(?!{_THING}\b){_WHICH}{_THING}){_NOBODYS})", "handle"),
    (rf"\bmonitor(?:s|ed|ing)?\b(?=[ -]+{_WHICH}{_MACHINERY}{_NOBODYS})", "handle"),
    # Raising a ticket is no pay raise, a warning on a screen is no warning to a worker, a bonus feature is no bonus.
    (rf"\brais(?:e|es|ing)\b(?=[ ]+{_WHICH}(?:tickets?|issues?|bugs?|alerts?|alarms?|flags?|errors?|exceptions?|questions?|concerns?|requests?|warnings?|awareness|incidents?|prs?|pull requests?|reports?|invoices?|orders?|events?|hands?|money|funds?|funding|limits?)\b)", "open"),
    (r"\b((?:show|display|print|log|hide|ignore|suppress|fix|render)(?:s|ed|ing)?(?: (?!late\b)[\w'-]+){0,4}?) warnings?\b", r"\1 note"),
    (r"\bwarnings?(?= (?:messages?|banners?|icons?|labels?|texts?|signs?|panels?|logs?)\b)", "note"),
    (r"\bbonus (?=(?:features?|points?|tips?|tracks?|rounds?|levels?|questions?|sections?|tasks?|goals?|chapters?|content|material|episodes?)\b)", "extra "),
    (r"\bfire(?:fox|walls?|walled|base|store|bird|wire|works?|place\w*)\b", "software"),
    # Accounts of people who left already. "AI deactivated drivers" is a decision and stays.
    (r"(?<!\bai )(?<!\bit )(?<!\bapp )(?<!\bbot )(?<!\bmodel )(?<!\bsystem )\b(?:deactivated|off-?boarded|inactive)(?:(?: and | or |/)(?:deactivated|off-?boarded|inactive)){0,2} (?=(?:employees?|staff|users?|colleagues?|people|individuals?|members?|profiles?|accounts?)\b)", "old "),
    (r"\b(?:are|were|is|was|been) (?:(?:already )?(?:deactivated|off-?boarded|inactive)(?: and | or |/))?(?:deactivated|off-?boarded)\b(?! (?:by|because|for|when|if)\b)", "are gone"),
    # Words that contain or resemble another: "determination" and "termination", "unset" and "upset".
    (r"\bdeterminations?\b", "finding"),
    (r"\bunset\b", "empty"),
    (r"\bupsert(?:s|ed|ing)?\b", "save"),
    (r"\bunrelated\b", "other"),
    (r"\bflush(?:es|ed|ing)?\b(?= (?:(?:the|all|to|its|our|pending|dns|query|redis|write) )*(?:cache\w*|buffers?|queues?|logs?|data|disk|memory|index\w*|records?|messages?)\b)|\b(?<=cache )flush(?:es|ed|ing)?\b", "clear"),
    (r"\buplift(?:s|ed|ing)?\b", "gain"),
    (r"\bperformance reviews? (?=(?:trainings?|templates?|slides?|guides?|calendar|reminders?|deadlines?|workshops?|season|faqs?|pages?|polic\w+)\b)", "yearly talk "),
    # Assigning a ticket is no school assignment, and an agent that goes on has no CV.
    (r"\bmak(?:e|es|ing) (?=(?:(?:the|a|an|your|our|task|ticket|issue|bug|case|lead|work|reviewer|automatic) )*assignments?\b)", "handling "),
    (r"\b(agent|bot|assistant|workflow|process|script|session|sync|automation|pipeline|game|app|player|timer|music|stream|service|device|they|it|we|you) resumes?\b(?! (?:screen|pars|review|rank|scor|filter|match|sort|upload|build|writ|check|analy|data|text|file)\w*)", r"\1 continue"),
    # An X-ray of a backlog, and the press as media or as a verb for a key.
    (r"\bx-?rays? (?:(?:view|look|vision|mode|scan) )?(?:of|into|for|through) (?=(?:(?:the|our|your|my|a|an|this|every|all|whole|entire) )*(?:\w+ )?(?:backlogs?|code ?bases?|code|repo\w*|jira|confluence|projects?|boards?|sites?|spaces?|portfolios?|architecture|pipelines?|databases?|work items?|tickets?|issues?|tech stack|dependenc\w*|apps?|workflows?)\b)", "overview of "),
    (r"\bx-?ray (?=(?:my|our|your|the) (?:\w+ )?(?:backlogs?|code ?bases?|repo\w*|jira|projects?|boards?|portfolios?)\b)", "check "),
    (r"\bpress (?=(?:reviews?|clippings?|mentions?|coverage|contacts?|kits?|room|office|team|desk)\b)", "media "),
    (r"\bpress(?:es|ed|ing)? (?=(?:(?:the|a|an|any|this) )?(?:\w+ )?(?:buttons?|keys?|enter|tab|escape|esc|ctrl|space ?bar|shortcuts?)\b)", "use "),
)
# "Diagnostics" of a build and the test app "Xray" name nothing medical, unless the text does.
_MEDICAL = re.compile(
    r"\b(?:medic\w*|patients?|clinic\w*|hospitals?|doctors?|physicians?|nurses?|diseases?|illness\w*|cancer\w*|tumou?rs?|skin|lesions?|blood|health\w*|imaging|radiolog\w*|patholog\w*|scans?|vitro|labs?|laborator\w*|symptoms?|treatments?"
    r"|therap\w*|mri|ct|ultrasound|dental|dentists?|teeth|tooth|lungs?|chest|bones?|fractures?|bod(?:y|ies)|animals?|pets?|vets?|veterinar\w*|luggage|baggage|airports?|cars?|vehicles?|engines?|lifts?|elevators?|clothes|nud\w*|undress\w*)\b", re.IGNORECASE)
_TEST_APP = re.compile(r"\b(?:jira|tests?|test cases?|zephyr|cucumber|release notes|qa)\b", re.IGNORECASE)
_DIAGNOSTICS, _XRAY = re.compile(r"\bdiagnostics?\b", re.IGNORECASE), re.compile(r"\bxray\b", re.IGNORECASE)

# Once a text speaks of usage credits or software agents, every later "credit" or "agent" in it means the same thing.
_USAGE_CREDITS = re.compile(r"\b(?:rovo|ai|usage|platform|api|token|compute|automation|monthly|metered)[- ]credits?\b(?! (?:scor|risk|worth|histor|applic|check|card|bureau|rating|decision|approv|assess|eligib|limit|offer|union))|\bcredits?[- ](?:usage|consumption|quotas?|allocations?)\b", re.IGNORECASE)
_LENDING = re.compile(r"\b(?:loans?|lend\w*|borrow\w*|mortgages?|creditworth\w*|(?:consumer|personal|bank|customer)[- ]credit|"
                      r"credit (?:scor\w*|risk|histor\w*|applic\w*|approv\w*|bureau|cards?|lines?|decisions?|eligib\w*|checks?|ratings?)|"
                      r"(?:approv|reject|grant|refus|deny|denie|decid)\w* (?:\w+ ){0,3}?credit)\b", re.IGNORECASE)
_SOFTWARE_AGENT = re.compile(r"\b(?:ai|rovo|custom|llm|mcp|autonomous|coding|sub|out[- ]of[- ]the[- ]box)[- ]?agents?\b", re.IGNORECASE)
_HUMAN_AGENT = re.compile(r"\b(?:human|live|(?:our|the|every|each|all) (?:support|service|helpdesk)|call[- ]cent(?:re|er)|contact[- ]cent(?:re|er)|sales|insurance|estate|field) agents?\b|\bagents?'?s? (?:voices?|faces?|moods?|calls?|shifts?|performance|productivity|speed)\b|"
                          r"\b(?:scor|rank|rat|evaluat|assess|monitor|watch|coach|grad)(?:e|es|s|ing|ed|ch|ches)?\b(?:\W+\w+){0,3}?\W+agents\b", re.IGNORECASE)
# A bug report or a design note for software: several technical words and nobody who works, studies, applies, votes or migrates.
# There the bare words below are technical too: "the worker restarts", "its candidates", "loses redundancy", "the migration fails".
_SOFTWARE = re.compile(
    r"\b(?:apis?|servers?|clusters?|containers?|(?:data)?nodes?|threads?|replicas?|cach(?:e|es|ed|ing)|commits?|repos?|json|xml|https?|sql|grpc|jvm|java|python|ruby|golang|rust|kafka|spark|hadoop|kubernetes|docker|pods?|exceptions?"
    r"|null|timeouts?|config\w*|compil\w*|runtime|checksums?|latency|throughput|sockets?|bytes?|metadata|schemas?|cli|sdk|jar|pipelines?|brokers?|shards?|partitions?|parsers?|endpoints?|webhooks?|hdfs|methods?|functions?|plugins?"
    r"|deserializ\w*|serializ\w*|refactor\w*|regex|stack ?trace|pull request|unit tests?|logs?|queues?|buffers?|dependenc(?:y|ies)|schedulers?|evict\w*|staging|databases?|disks?|kernel|rollbacks?|middleware|localhost|cron(?:jobs?)?|heap)\b", re.IGNORECASE)
_MANY_SOFTWARE_WORDS = 4
_PEOPLE_AREA = re.compile(
    r"\b(?:employ(?:ee|er|ment)\w*|staff|hr|human resources|workforce|recruit\w*|hir(?:e|es|ing)|applicants?|job (?:seekers?|interviews?|offers?|ads?)|vacanc\w*|salar\w*|payroll|wages?|shifts?|factory (?:workers?|floor|staff)|factories|warehouse|couriers?|drivers?|colleagues"
    r"|students?|pupils?|teachers?|schools?|universit\w*|exams?|migrants?|asylum|immigra\w*|visas?|refugees?|passports?|voters?|politic\w*|résumés?|resumes|resume (?:screen|pars|review|rank|scor|filter|match|sort)\w*|(?:a|the|their|your|each|every|my) resume|cvs?|patients?|police|courts?|customers? (?:service|support) agents?|performance (?:review|rating)s?)\b", re.IGNORECASE)
_BARE = tuple((re.compile(pattern, re.IGNORECASE), word) for pattern, word in (
    (r"\bworkers?\b", "process"), (r"\bcandidates?\b", "option"), (r"\bredundanc(?:y|ies)\b", "spare copy"), (r"\bplacements?\b", "layout"),
    (r"\bterminat\w+\b", "end"), (r"\bpromot\w+\b", "publish"), (r"\btest(?:s|ed|ing)?\b", "check"), (r"\braces?\b", "timing bug"), (r"\bstress\w*\b", "load"),
    (r"\bmigrat\w+\b", "move"), (r"\bcredits?\b(?! (?:scor|risk|worth|histor|applic|check|card|bureau|rating))", "units"), (r"\bjunctions?\b", "link"), (r"\brounds?\b", "step"), (r"\bmri\b", "ruby"), (r"\ballowances?\b", "limit"), (r"\bmachines?\b", "host"), (r"\bpipelines?\b", "job")))
# ... unless the text names a person, a hand or what somebody gets: "API decides which workers get terminated".
_ABOUT_PEOPLE = re.compile(
    r"\b(?:persons?|person'?s|people|somebody|someone|who gets|which (?:workers?|agents?|customers?|people|persons?|drivers?|nurses?)|customers?|tenants?|famil(?:y|ies)|(?:a|the|his|her|their) (?:hand|finger|face)s?|hands|fingers|photos?|selfies?|faces?|housing|race\b(?! (?:conditions?|free))[^.;]{0,20}\b(?:ethnic\w*|religion))\b", re.IGNORECASE)
# Names in code: runWorker, ThreadPoolExecutor.
_IDENTIFIER = re.compile(r"\b[a-z]{2,}(?:[A-Z][a-z0-9]+)+\b|\b(?:[A-Z][a-z0-9]+){3,}\b")
_WORD, _CREDITS, _AGENTS = re.compile(r"\w+"), re.compile(r"\bcredits?\b", re.IGNORECASE), re.compile(r"\bagents\b", re.IGNORECASE)
_RULES = tuple((re.compile(pattern, re.IGNORECASE | re.MULTILINE), word) for pattern, word in (*_OFFICE_PHRASES, *_PHRASES))


def mask_software_terms(text: str) -> str:
    """The text with code removed and technical phrases replaced by a neutral word. Line breaks stay."""
    out = _CODE.sub(" ", text or "")
    if len(_WORD.findall(out)) < 3:  # the whole description stands in a code block
        out = text or ""
    plain = out
    if _USAGE_CREDITS.search(out) and not _LENDING.search(out):
        out = _CREDITS.sub("units", out)
    if _SOFTWARE_AGENT.search(out) and not _HUMAN_AGENT.search(out):
        out = _AGENTS.sub("ai tools", out)
    if not _MEDICAL.search(out):
        out = _DIAGNOSTICS.sub("error details", out)
        if _TEST_APP.search(out):
            out = _XRAY.sub("test app", out)
    for pattern, word in _RULES:
        out = pattern.sub(word, out)
    if len({word.lower() for word in _SOFTWARE.findall(f"{plain} {out}")}) >= _MANY_SOFTWARE_WORDS and not _PEOPLE_AREA.search(_IDENTIFIER.sub(" ", out)) and not _ABOUT_PEOPLE.search(_IDENTIFIER.sub(" ", out)):
        out = _IDENTIFIER.sub(" ", out)
        for pattern, word in _BARE:
            out = pattern.sub(word, out)
    return out
