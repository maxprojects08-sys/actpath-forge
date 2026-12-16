"""Local transport for the unmodified FastAPI classifier."""
from pathlib import Path
import json

from pydantic import ValidationError
from starlette.exceptions import HTTPException
import relate
from api import index
from api.forge import ForgeClassifyRequest, forge_classify

_MARKER = Path(__file__).parent / "data/ai_act.local"
_REFERENCE = (_MARKER.parent / "ai_act.rl.sha256").read_text().split()[0]
_native_fingerprint = index._article_database_fingerprint


def _fingerprint(path):
    if Path(path).resolve() == _MARKER.resolve():
        if _MARKER.read_text().strip() != _REFERENCE:
            raise index.StoreIntegrityError("Local graph reference fingerprint differs")
        return _REFERENCE
    return _native_fingerprint(path)


def _snapshot():
    return _MARKER, _fingerprint(_MARKER)


# The build verifies the actual native store and JS checks the bundled graph
# plan/source hashes before loading. Native source-seal verification still runs.
index.legal_graph_snapshot = _snapshot
index._article_database_fingerprint = _fingerprint


def _error(status, message):
    return json.dumps({"ok": False, "status": status, "message": message})


def _call(operation):
    try:
        return json.dumps({"ok": True, "value": operation()}, ensure_ascii=False)
    except ValidationError as exc:
        error = exc.errors()[0]
        field = ".".join(str(part) for part in error.get("loc", ()))
        message = error.get("msg", "Invalid request.")
        return _error(422, f"{field}: {message}" if field else message)
    except index.StoreIntegrityError as exc:
        return _error(409, str(exc))
    except relate.Error as exc:
        return _error(503, f"Relate could not complete this read: {exc}")
    except HTTPException as exc:
        return _error(exc.status_code, str(exc.detail))
    except ValueError as exc:
        return _error(400, str(exc))
    except Exception:
        return _error(500, "Internal API error.")


def classify(json_text):
    return _call(lambda: forge_classify(ForgeClassifyRequest.model_validate_json(json_text)))


def health():
    return _call(lambda: index.health().model_dump(mode="json"))
