"""User profile APIs."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends

from ..dependencies.auth import AuthenticatedUser, get_current_user
from ..services import chat_service
from ..services.firebase import FirebaseConfigurationError
from fastapi import HTTPException

router = APIRouter(prefix="/api/users", tags=["users"])


@router.post("/sync")
async def sync_user(
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Create or update the authenticated user's Firestore profile.

    Verifies the Firebase token, then upserts `users/{uid}` with uid, email,
    createdAt, lastSeen, isOnline. Returns basic user information. The UID
    and email come from the verified token, not from the request body.
    """

    try:
        return chat_service.sync_user_profile(user.uid, user.email)
    except FirebaseConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("")
async def list_users(
    user: AuthenticatedUser = Depends(get_current_user),
) -> List[dict]:
    """Return all registered users except the current authenticated user."""

    try:
        return chat_service.list_users_excluding(user.uid)
    except FirebaseConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
