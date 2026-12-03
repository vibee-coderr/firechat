"""Chat history API."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query

from ..config import get_settings
from ..dependencies.auth import AuthenticatedUser, get_current_user
from ..services import chat_service
from ..services.firebase import FirebaseConfigurationError

router = APIRouter(prefix="/api/messages", tags=["messages"])


@router.get("/{chat_id}")
async def get_chat_messages(
    chat_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    user: AuthenticatedUser = Depends(get_current_user),
) -> List[dict]:
    """Return chat history for a conversation in chronological order.

    Verifies the Firebase token AND that the authenticated user is a
    participant in `conversations/{chat_id}.participants`. Returns up to
    `limit` messages ordered oldest -> newest.
    """

    settings = get_settings()
    # Clamp to a reasonable maximum.
    effective_limit = min(limit, settings.max_message_limit)

    try:
        return chat_service.get_messages(
            chat_id=chat_id,
            uid=user.uid,
            limit=effective_limit,
        )
    except chat_service.ConversationAccessError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FirebaseConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
