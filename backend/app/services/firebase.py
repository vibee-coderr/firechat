"""Firebase Admin SDK initialization and ID-token verification.

The service account JSON is loaded securely from a local file referenced by
`FIREBASE_SERVICE_ACCOUNT_PATH`. The file is never read into the frontend,
never logged, and must not be committed (see `.gitignore`). No fake
credentials are generated here.
"""

from __future__ import annotations

import os
from typing import Any, Dict, Optional

import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials, firestore

from ..config import get_settings


class FirebaseConfigurationError(RuntimeError):
    """Raised when Firebase Admin cannot be initialized from configuration."""


class InvalidFirebaseTokenError(RuntimeError):
    """Raised when a Firebase ID token cannot be verified."""


_firebase_app: Optional[firebase_admin.App] = None


def initialize_firebase() -> firebase_admin.App:
    """Initialize Firebase Admin once using a service account file.

    Reads `FIREBASE_SERVICE_ACCOUNT_PATH` (path to the service account JSON
    downloaded from the Firebase Console) and optional `FIREBASE_PROJECT_ID`.
    Raises `FirebaseConfigurationError` with a clear, actionable message if
    configuration is missing or invalid. Never prints credential contents.
    """

    global _firebase_app

    if _firebase_app is not None:
        return _firebase_app

    # If Firebase Admin was already initialized elsewhere, reuse it.
    if firebase_admin._apps:  # pragma: no cover - defensive
        _firebase_app = firebase_admin.get_app()
        return _firebase_app

    settings = get_settings()
    service_account_path = settings.firebase_service_account_path

    if not service_account_path:
        raise FirebaseConfigurationError(
            "FIREBASE_SERVICE_ACCOUNT_PATH is not set. Set it in backend/.env "
            "to the path of your Firebase service account JSON file "
            "(default ./serviceAccountKey.json)."
        )

    if not os.path.isfile(service_account_path):
        raise FirebaseConfigurationError(
            f"Firebase service account file not found at '{service_account_path}'. "
            "Download it from Firebase Console > Project settings > Service "
            "accounts > Generate new private key, save it as "
            "backend/serviceAccountKey.json, and set FIREBASE_SERVICE_ACCOUNT_PATH. "
            "Do not commit this file."
        )

    try:
        # `credentials.Certificate` reads the private key from disk. We do not
        # log its contents and never expose it to the frontend.
        cred = credentials.Certificate(service_account_path)
    except (ValueError, FileNotFoundError) as exc:
        raise FirebaseConfigurationError(
            f"Could not load Firebase service account from '{service_account_path}'. "
            "Ensure it is a valid Firebase Admin SDK service account JSON file."
        ) from exc

    options: Dict[str, Any] = {}
    if settings.firebase_project_id:
        options["projectId"] = settings.firebase_project_id

    try:
        _firebase_app = firebase_admin.initialize_app(cred, options or None)
    except ValueError as exc:
        # e.g. default app already initialized
        _firebase_app = firebase_admin.get_app()
        return _firebase_app
    return _firebase_app


def get_app() -> firebase_admin.App:
    """Return the initialized Firebase app, initializing it if needed."""

    if _firebase_app is not None:
        return _firebase_app
    return initialize_firebase()


def get_db() -> Any:
    """Return the Firestore client for the initialized Firebase app."""

    return firestore.client(get_app())


def verify_firebase_token(token: str) -> Dict[str, Any]:
    """Verify a Firebase ID token and return its decoded claims.

    The token is never logged. Raises `InvalidFirebaseTokenError` on any
    verification failure and `FirebaseConfigurationError` if Firebase Admin
    is not configured.
    """

    if not token or not isinstance(token, str) or not token.strip():
        raise InvalidFirebaseTokenError("Missing Firebase ID token.")

    app = get_app()

    try:
        return firebase_auth.verify_id_token(token.strip(), app=app)
    except firebase_auth.ExpiredIdTokenError as exc:
        raise InvalidFirebaseTokenError("Firebase ID token has expired.") from exc
    except firebase_auth.RevokedIdTokenError as exc:
        raise InvalidFirebaseTokenError("Firebase ID token has been revoked.") from exc
    except firebase_auth.InvalidIdTokenError as exc:
        raise InvalidFirebaseTokenError("Invalid Firebase ID token.") from exc
    except firebase_auth.UserDisabledError as exc:
        raise InvalidFirebaseTokenError("Firebase user account is disabled.") from exc
    except FirebaseConfigurationError:
        raise
    except Exception as exc:  # noqa: BLE001 - convert all verification failures
        raise InvalidFirebaseTokenError("Could not verify Firebase ID token.") from exc


def extract_identity(decoded: Dict[str, Any]) -> Dict[str, Any]:
    """Pull the authenticated identity out of decoded Firebase token claims."""

    uid = decoded.get("uid") or decoded.get("sub")
    return {
        "uid": uid,
        "email": decoded.get("email"),
        "email_verified": bool(decoded.get("email_verified", False)),
    }
