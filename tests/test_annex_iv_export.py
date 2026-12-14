"""The Forge dossier's copy of Annex IV matches the legal graph."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_forge_annex_iv_is_up_to_date():
    result = subprocess.run([sys.executable, str(ROOT / "scripts" / "export_annex_iv.py"), "--check"], capture_output=True, text=True)
    assert result.returncode == 0, result.stdout
