"""Ask the ActPath engine every case of the quiz "Beat the law" and store its answers for the offline tests.

    python -m scripts.build_quiz

Run it after a change to forge/src/quiz/cases.js or forge/test/fixtures/quiz-flips.json (the full text of each case with
its one detail changed). The cases are JavaScript, because the Forge app plays them, so node prints them. The answers go
to forge/test/fixtures/quiz-engine.json: forge/test/quiz-cases.test.js compares them with what the quiz tells the
player, tests/test_quiz_cases.py compares them with the engine as it is now.
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from api.index import app

FORGE = Path(__file__).resolve().parents[1] / "forge"
FLIPS = FORGE / "test" / "fixtures" / "quiz-flips.json"
STORED = FORGE / "test" / "fixtures" / "quiz-engine.json"
PRINT_CASES = 'import("./src/quiz/cases.js").then(({ CASES }) => console.log(JSON.stringify(CASES)))'
# The provisions that decide a risk class: a point of Article 5(1), a paragraph of Article 50 or a point of Annex III.
DECIDES = re.compile(r"Article 5\(1\)\([a-z]+\)|Article 50\(\d\)|Annex III, point \d\([a-z]\)")


def ask(client: TestClient, role: str, text: str) -> dict[str, Any]:
    """The engine's answer to one text, asked the way the Forge app asks: only the class and the provisions behind it."""
    response = client.post("/api/forge/classify", json={"description": text, "role": role})
    response.raise_for_status()
    verdict = response.json()["verdict"] or {"label": None, "legal_basis": []}
    provisions = sorted({basis.replace("III, ", "III ") for basis in verdict["legal_basis"] if DECIDES.fullmatch(basis)})
    return {"role": role, "text": text, "label": verdict["label"], "provisions": provisions}


def main() -> None:
    printed = subprocess.run(["node", "-e", PRINT_CASES], cwd=FORGE, capture_output=True, text=True, encoding="utf-8", check=True)
    flips = json.loads(FLIPS.read_text(encoding="utf-8"))
    with TestClient(app) as client:
        stored = [{
            "id": case["id"],
            "case": ask(client, case["role"], case["text"]),
            "flip": ask(client, flips[case["id"]]["role"], flips[case["id"]]["text"]),
        } for case in json.loads(printed.stdout)]
    STORED.write_text(json.dumps(stored, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(stored)} cases stored in {STORED.relative_to(FORGE.parent)}")


if __name__ == "__main__":
    main()
