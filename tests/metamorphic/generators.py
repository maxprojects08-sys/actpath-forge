"""Generate reproducible request pairs from the legal graph and its transition dates."""
from dataclasses import dataclass
from itertools import product
import json
from pathlib import Path
import random

SEED = 2744
NODES = json.loads((Path(__file__).parents[2] / "data/ai_act.json").read_text())["nodes"]
POINTS = [node["point_code"] for node in NODES if node["label"] == "AnnexIIIPoint"]
PRACTICES = [node for node in NODES if node["label"] == "ProhibitedPractice"]
TASKS = [node["intake_code"] for node in NODES if node["label"] == "ExceptionTask"]
DATES = sorted({"2024-08-01", "2031-12-31", *(n["date"] for n in NODES if n["label"] == "ApplicationDate")})
ROLES = ("provider", "deployer")
DESCRIPTION = "This AI system produces outputs for our organisation."
TRIGGERS = ("direct_human_interaction", "generates_synthetic_content", "emotion_recognition",
            "biometric_categorisation", "public_interest_text", "provides_gpai_model", "annex_i_product")
TEXTS = (DESCRIPTION.lower(), "  " + DESCRIPTION.replace(" ", "  "), DESCRIPTION.rstrip(".") + "!",
         DESCRIPTION + " The meeting is on Monday.")
PROVIDER_DUTIES = ("risk_management", "technical_documentation", "provider_obligations",
                   "provider_conformity_assessment", "provider_registration")
DEPLOYER_DUTIES = ("deployer_use_as_instructed", "deployer_human_oversight", "deployer_monitoring_and_notice")
TIME_POINTS = ("1(c)", "2", "3(b)", "4(a)", "5(b)", "5(c)", "6(c)", "7(b)", "8(a)")


@dataclass(frozen=True)
class Case:
    id: str
    invariant: str
    before: dict
    after: dict | None = None
    duty: str | None = None


def profile(role, *, points=(), day="2031-12-31", **answers):
    return {"title": "Project system", "description": DESCRIPTION, "role": role, "all_duties": True,
            "annex_iii_points": list(points), "as_of": day, "answers": answers}


def cases():
    rng = random.Random(SEED)
    for role, point in product(ROLES, POINTS):
        high = profile(role, points=[point])
        yield Case(f"annex-evidence-{role}-{point}", "graph-evidence", high)
        second = rng.choice([candidate for candidate in POINTS if candidate != point])
        yield Case(f"annex-added-{role}-{point}", "monotonic", high, profile(role, points=[point, second]))
        for day in DATES if point in TIME_POINTS else (DATES[-1],):
            current = profile(role, points=[point], day=day)
            yield Case(f"timing-{role}-{point}-{day}", "timing", current)
            yield Case(f"continuity-{role}-{point}-{day}", "continuity", current, high)
            yield Case(f"roles-{role}-{point}-{day}", "role", current)
            yield Case(f"citations-{role}-{point}-{day}", "citation", current)
            yield Case(f"rank-{role}-{point}-{day}", "monotonic", profile(role, day=day), current)
            for duty in (*PROVIDER_DUTIES, *DEPLOYER_DUTIES):
                yield Case(f"role-duty-{role}-{point}-{day}-{duty}", "role-duty", current, duty=duty)
        texts = TEXTS if point in TIME_POINTS else (rng.choice(TEXTS),)
        for i, text in enumerate(texts):
            yield Case(f"text-{role}-{point}-{i}", "text", high, {**high, "description": text})
        task = rng.choice(TASKS)
        exception = dict(exception_task_codes=[task], exception_no_significant_risk=True,
                         exception_no_material_influence=True, human_final_decision=True)
        profiled = profile(role, points=[point], **exception, profiles_natural_persons=True)
        yield Case(f"profiling-{role}-{point}", "profiling", profiled)
        yield Case(f"profiling-citation-{role}-{point}", "citation", profiled)
    for role, practice, point in product(ROLES, PRACTICES, ("4(a)", "5(b)")):
        flag = practice["intake_code"]
        before = profile(role, possible_prohibited_practices=[flag])
        after = profile(role, points=[point], possible_prohibited_practices=[flag], direct_human_interaction=True)
        yield Case(f"dominance-{role}-{flag}-{point}", "dominance", before, after)
        yield Case(f"prohibition-citation-{role}-{flag}-{point}", "citation", after)
    for role, trigger in product(ROLES, TRIGGERS):
        before = profile(role, **{trigger: True})
        after = profile(role, points=["4(a)"], **{trigger: True})
        yield Case(f"trigger-rank-{role}-{trigger}", "monotonic", before, after)
        yield Case(f"trigger-cite-{role}-{trigger}", "citation", before)
    for role, point in product(ROLES, ("1(c)", "4(a)", "5(b)")):
        yield Case(f"repeat-{role}-{point}", "repeat", profile(role, points=[point]))
    implied = profile("deployer", points=["4(a)"])
    yield Case("explicit-implied-role", "text", implied, {**implied, "role": None,
                                                           "answers": {"role": "deployer"}})
    chatbot = {"title": "Support chatbot", "description": "An AI chatbot answers customer questions.",
               "as_of": "2031-12-31"}
    yield Case("answer-implied-role", "implied-answer", chatbot,
               {**chatbot, "description": "We use a vendor AI chatbot to answer customer questions."})
    yield Case("before-first-version", "before-law", profile("deployer", points=["4(a)"], day="2024-07-31"))
