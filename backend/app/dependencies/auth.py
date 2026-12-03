"""Authentication dependency: verify Firebase ID token on every request.

The frontend sends `Authorization: Bearer <FIREBASE_ID_TOKEN>`. We verify
the token with Firebase Admin SDK and expose the authenticated UID/email.
A `senderId` (or `uid`) supplied in a request body is never trusted.
"""

from __future__ import annotations

from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from ..services.firebase import (
    FirebaseConfigurationError,
    InvalidFirebaseTokenError,
    extract_identity,
    verify_firebase_token,
)

# auto_error=False so we can return a clear 401 instead of FastAPI's default.
bearer_scheme = HTTPBearer(auto_error=False)


class AuthenticatedUser(BaseModel):
    """Identity derived from a verified Firebase ID token."""

    uid: str
    email: Optional[str] = None
    email_verified: bool = False


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency returning the verified user, or raising 401/503."""

    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header. Provide 'Authorization: Bearer <Firebase ID token>'.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()

    try:
        decoded = verify_firebase_token(token)
    except FirebaseConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except InvalidFirebaseTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    identity = extract_identity(decoded)
    if not identity.get("uid"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not determine authenticated user from token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AuthenticatedUser(
        uid=identity["uid"],
        email=identity.get("email"),
        email_verified=identity.get("email_verified", False),
    )
