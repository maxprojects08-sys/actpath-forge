"""Build data/second_look.json, the weights that actpath/second_look.py uses to decide whether a short sentence deserves a question.

    pip install scikit-learn
    python -m scripts.build_second_look

The examples are the labelled sentences of actpath/intake_exemplars.json and tests/fixtures/second_look_sentences.tsv (origin, label, sentence).
"typed" sentences were written the way people type into the box and count eight times as much as the others; "ticket" ones are titles of
public Apache issues, so that software words stay calm. The weights only choose between
"ask" and "do not ask", so a wrong weight costs one question or misses one: it never makes a verdict.

--check prints how many sentences would be asked about when a fifth of the typed ones is kept out of the building, five times in turn.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from actpath.intent_match import EXEMPLARS_PATH
from actpath.second_look import PAGE_TITLE, WEIGHTS_PATH, features

SENTENCES = Path("tests/fixtures/second_look_sentences.tsv")
KEPT = 20_000
PER_USE = 1_500
THRESHOLD = -0.13  # 84 % of the serious English sentences that were kept out of the building are asked about, and 8 % of the harmless ones
ANOTHER_LANGUAGE = 0.6  # half of the serious sentences in other languages, and one harmless sentence in sixty
OTHERS = 0.12
SCALE = 0.12


def quiet(label: str) -> bool:
    """No question is due: ordinary uses, and those that only need a notice or belong to a model provider."""
    return label in ("minimal", "gpai") or label.startswith("art50")


def examples() -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    rows = [line.split("\t", 2) for line in SENTENCES.read_text(encoding="utf-8").splitlines()]
    bank = json.loads(EXEMPLARS_PATH.read_text(encoding="utf-8"))["categories"]
    typed = [(text, label) for origin, label, text in rows if origin == "typed"]
    others = [(text, label) for origin, label, text in rows if origin != "typed"]
    return typed, others + [(text, label) for label, entry in bank.items() for text in entry["exemplars"]]


def build(typed: list[tuple[str, str]], others: list[tuple[str, str]]) -> dict:
    import numpy as np
    import scipy.sparse as sp
    from sklearn.linear_model import LogisticRegression

    rows = typed + others
    counted = [features(text) for text, _ in rows]
    names: dict[str, int] = {}
    for row in counted:
        for feature in row:
            names.setdefault(feature, len(names))
    cells = [(i, names[f], v) for i, row in enumerate(counted) for f, v in row.items()]
    at, column, value = (np.array(part) for part in zip(*cells))
    table = sp.csr_matrix((value, (at.astype(np.int32), column.astype(np.int32))), shape=(len(rows), len(names)))
    seen = np.asarray((table > 0).sum(0)).ravel()
    keep = np.where(seen >= 2)[0]
    seen, table = seen[keep], table[:, keep]
    rare = np.log((1 + len(rows)) / (1 + seen)) + 1
    table = table.multiply(rare * SCALE).tocsr()
    table.indices, table.indptr = table.indices.astype(np.int32), table.indptr.astype(np.int32)
    labels = np.array([label for _, label in rows])
    serious = np.array([not quiet(label) for label in labels])
    model = LogisticRegression(C=10, max_iter=300, class_weight="balanced", solver="liblinear", random_state=0)
    model.fit(table, serious, sample_weight=[1.0] * len(typed) + [OTHERS] * len(others))
    weight = model.coef_[0]
    known = serious & (labels != "serious")
    uses = sorted(set(labels[known]))
    usual = np.asarray(table[known].mean(0)).ravel()
    entries: dict[int, list[float]] = {int(i): [round(float(weight[i] * rare[i] * SCALE), 3)] for i in np.argsort(-np.abs(weight) * rare * np.sqrt(seen))[:KEPT]}
    for number, use in enumerate(uses):
        typical = np.asarray(table[labels == use].mean(0)).ravel() - 0.5 * usual
        best = np.argsort(-typical)[:PER_USE]
        length = np.linalg.norm(typical[best])
        for i in best:
            if typical[i] > 0:
                entries.setdefault(int(i), [0]).extend((number, round(float(typical[i] / length * rare[i] * SCALE), 3)))
    column_names = {position: name for name, position in names.items()}
    return {"about": "Weights of actpath/second_look.py, built by scripts/build_second_look.py: [for or against a question, use, similarity, use, similarity, ...]",
            "threshold": THRESHOLD, "threshold_in_another_language": ANOTHER_LANGUAGE, "bias": round(float(model.intercept_[0]), 4), "uses": uses,
            "weights": {column_names[int(keep[i])]: entry for i, entry in sorted(entries.items())}}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    typed, others = examples()
    if not parser.parse_args().check:
        WEIGHTS_PATH.write_text(json.dumps(build(typed, others), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{WEIGHTS_PATH}: {WEIGHTS_PATH.stat().st_size:,} bytes from {len(typed) + len(others):,} sentences")
        return
    from actpath import second_look

    asked: dict[tuple[bool, bool], list[bool]] = {(english, serious): [] for english in (True, False) for serious in (True, False)}
    offered: list[bool] = []
    for part in range(5):
        model = build([row for i, row in enumerate(typed) if i % 5 != part], others)
        second_look._weights = lambda model=model: model  # type: ignore[assignment]
        for text, label in typed[part::5]:
            uses = second_look.likely_uses(PAGE_TITLE + text)
            asked[not second_look.in_another_language(text), not quiet(label)].append(bool(uses))
            if uses and not quiet(label) and label != "serious":  # "serious": nobody noted which use it is
                offered.append(label in uses)
    for english, name in ((True, "English"), (False, "other languages")):
        serious, harmless = asked[english, True], asked[english, False]
        print(f"{name}: asked about {sum(serious)} of {len(serious)} serious and {sum(harmless)} of {len(harmless)} harmless sentences")
    print(f"the right use was offered in {sum(offered)} of {len(offered)}")


if __name__ == "__main__":
    main()
