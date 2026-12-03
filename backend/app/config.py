"""Application configuration loaded from environment variables.

All secrets and Firebase settings come from the environment (or a local
`.env` file). Nothing sensitive is hard-coded. See `backend/.env.example`.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

# Load variables from a local `.env` file if present. Real environment
# variables always take precedence over values in `.env`.
load_dotenv()


@dataclass(frozen=True)
class Settings:
    """Runtime settings for the FireChat backend."""

    firebase_project_id: str
    firebase_service_account_path: str
    frontend_url: str

    # WebSocket / message limits (sensible defaults; not required env vars).
    max_message_length: int = 4000
    default_message_limit: int = 50
    max_message_limit: int = 100
    ws_auth_timeout_seconds: float = 10.0


def get_settings() -> Settings:
    """Read current settings from the environment."""

    return Settings(
        firebase_project_id=os.getenv("FIREBASE_PROJECT_ID", "").strip(),
        firebase_service_account_path=os.getenv(
            "FIREBASE_SERVICE_ACCOUNT_PATH", "./serviceAccountKey.json"
        ).strip(),
        frontend_url=os.getenv("FRONTEND_URL", "http://localhost:5173").strip(),
        max_message_length=int(os.getenv("MAX_MESSAGE_LENGTH", "4000")),
        default_message_limit=int(os.getenv("DEFAULT_MESSAGE_LIMIT", "50")),
        max_message_limit=int(os.getenv("MAX_MESSAGE_LIMIT", "100")),
        ws_auth_timeout_seconds=float(os.getenv("WS_AUTH_TIMEOUT_SECONDS", "10")),
    )
