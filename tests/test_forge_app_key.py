"""Optional shared key between the Forge app and /api/forge/: off unless ACTPATH_FORGE_KEYS is set."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.index import app

client = TestClient(app)
BODY = {"description": "A customer support chatbot that answers questions about our products.", "role": "provider"}


def post(headers: dict[str, str] | None = None):
    return client.post("/api/forge/classify", json=BODY, headers=headers or {})


def test_no_key_configured_answers_everyone(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ACTPATH_FORGE_KEYS", raising=False)
    assert post().status_code == 200
    assert post({"X-ActPath-Key": "anything"}).status_code == 200


def test_configured_key_is_required_on_forge_routes_only(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ACTPATH_FORGE_KEYS", "old-key, new-key")
    assert post().status_code == 401
    assert post({"X-ActPath-Key": "wrong"}).status_code == 401
    assert "only answers the ActPath Forge app" in post().json()["error"]["message"]
    assert post({"X-ActPath-Key": "new-key"}).status_code == 200
    assert post({"X-ActPath-Key": "old-key"}).status_code == 200, "a second key allows rotation"
    assert client.get("/api/health").status_code == 200, "health stays open for monitoring"
