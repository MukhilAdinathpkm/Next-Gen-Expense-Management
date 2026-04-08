from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
POLICY_UPLOAD_DIR = DATA_DIR / "policy_rules"
POLICY_STATE_FILE = POLICY_UPLOAD_DIR / "active_policy.json"
DEFAULT_POLICY_FILE = DATA_DIR / "expense_policy_text.pdf"


def _sanitize_filename(name: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return clean or "policy.pdf"


def ensure_policy_store() -> None:
    POLICY_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _read_state() -> dict[str, Any]:
    if not POLICY_STATE_FILE.exists():
        return {}

    try:
        with open(POLICY_STATE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _write_state(state: dict[str, Any]) -> None:
    ensure_policy_store()
    with open(POLICY_STATE_FILE, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)


def get_active_policy_key() -> str:
    state = _read_state()
    return state.get("active_policy_key", "default")


def get_policy_path_from_key(policy_key: str) -> Path:
    if policy_key == "default":
        return DEFAULT_POLICY_FILE
    return POLICY_UPLOAD_DIR / policy_key


def get_active_policy_path() -> Path:
    path = get_policy_path_from_key(get_active_policy_key())
    if path.exists():
        return path
    return DEFAULT_POLICY_FILE


def set_active_policy(policy_key: str) -> None:
    target = get_policy_path_from_key(policy_key)
    if not target.exists():
        raise FileNotFoundError(f"Policy file not found: {policy_key}")

    state = {
        "active_policy_key": policy_key,
        "updated_at": datetime.utcnow().isoformat(),
    }
    _write_state(state)


def save_uploaded_policy(filename: str, content: bytes) -> str:
    ensure_policy_store()
    safe_name = _sanitize_filename(filename)
    timestamp = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    key = f"{timestamp}_{safe_name}"

    destination = POLICY_UPLOAD_DIR / key
    with open(destination, "wb") as f:
        f.write(content)

    return key


def list_policies() -> list[dict[str, Any]]:
    ensure_policy_store()
    active_key = get_active_policy_key()

    items: list[dict[str, Any]] = []

    if DEFAULT_POLICY_FILE.exists():
        items.append(
            {
                "key": "default",
                "name": DEFAULT_POLICY_FILE.name,
                "is_default": True,
                "is_active": active_key == "default",
                "uploaded_at": None,
            }
        )

    for path in sorted(POLICY_UPLOAD_DIR.glob("*.pdf"), reverse=True):
        uploaded_at = datetime.utcfromtimestamp(path.stat().st_mtime).isoformat()
        items.append(
            {
                "key": path.name,
                "name": path.name,
                "is_default": False,
                "is_active": path.name == active_key,
                "uploaded_at": uploaded_at,
            }
        )

    if not any(item["is_active"] for item in items) and items:
        items[0]["is_active"] = True

    return items
