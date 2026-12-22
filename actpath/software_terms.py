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
    # Credits that are units of use.
    (r"\b(?:rovo|ai|usage|platform|cloud|api|compute|token|(?<!interest[- ])free|monthly|trial|prompt|model|automation|metered)[- ]credits?\b", "units"),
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
)
# Once a text speaks of usage credits or software agents, every later "credit" or "agent" in it means the same thing.
_USAGE_CREDITS = re.compile(r"\b(?:rovo|ai|usage|platform|api|token|compute|automation|monthly|metered)[- ]credits?\b|\bcredits?[- ](?:usage|consumption|quotas?|allocations?)\b", re.IGNORECASE)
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
_RULES = tuple((re.compile(pattern, re.IGNORECASE | re.MULTILINE), word) for pattern, word in _PHRASES)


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
    for pattern, word in _RULES:
        out = pattern.sub(word, out)
    if len({word.lower() for word in _SOFTWARE.findall(f"{plain} {out}")}) >= _MANY_SOFTWARE_WORDS and not _PEOPLE_AREA.search(_IDENTIFIER.sub(" ", out)) and not _ABOUT_PEOPLE.search(_IDENTIFIER.sub(" ", out)):
        out = _IDENTIFIER.sub(" ", out)
        for pattern, word in _BARE:
            out = pattern.sub(word, out)
    return out
