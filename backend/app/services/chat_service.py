"""Firestore chat persistence: users, conversations, messages, presence.

All access to Firestore happens here on the backend. The React frontend
never reads or writes chat data in Firestore directly. Because Firebase
Admin SDK uses server privileges (it bypasses Firestore Security Rules),
membership is validated explicitly in code before any conversation access.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from firebase_admin import firestore

from .firebase import get_db

USERS_COLLECTION = "users"
CONVERSATIONS_COLLECTION = "conversations"
MESSAGES_COLLECTION = "messages"

SERVER_TIMESTAMP = firestore.SERVER_TIMESTAMP

MAX_MESSAGE_LENGTH = 4000


class ConversationAccessError(RuntimeError):
    """Raised when a user is not a participant in a conversation."""


class InvalidMessageError(RuntimeError):
    """Raised when message content is invalid."""


class ConversationNotFoundError(RuntimeError):
    """Raised when a conversation does not exist."""


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def generate_chat_id(uid1: str, uid2: str) -> str:
    """Generate a consistent one-to-one conversation ID from two UIDs.

    chatId = "_".join(sorted([uid1, uid2])). Sorting guarantees the same ID
    regardless of argument order. No duplicate conversations can be created
    for the same pair because the document ID is deterministic.
    """

    if not uid1 or not uid2:
        raise ValueError("Both user IDs are required to build a chat ID.")
    if uid1 == uid2:
        raise ValueError("A user cannot start a one-to-one chat with themselves.")
    return "_".join(sorted([uid1, uid2]))


def _iso(value: Any) -> Optional[str]:
    """Convert Firestore timestamps/datetimes to ISO 8601 strings."""

    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if hasattr(value, "isoformat"):
        try:
            return value.isoformat()
        except Exception:  # noqa: BLE001
            return str(value)
    return str(value)


def validate_message_text(text: Any, max_length: int = MAX_MESSAGE_LENGTH) -> str:
    """Validate message content; return cleaned text."""

    if not isinstance(text, str):
        raise InvalidMessageError("Message text must be a string.")
    cleaned = text.strip()
    if not cleaned:
        raise InvalidMessageError("Message text cannot be empty.")
    if len(cleaned) > max_length:
        raise InvalidMessageError(
            f"Message text cannot exceed {max_length} characters."
        )
    return cleaned


def serialize_message(data: Dict[str, Any], message_id: str, chat_id: str) -> Dict[str, Any]:
    """Normalize a Firestore message document into the API event shape."""

    return {
        "id": message_id,
        "chatId": chat_id,
        "senderId": data.get("senderId"),
        "text": data.get("text", ""),
        "createdAt": _iso(data.get("createdAt")),
    }


def serialize_user(data: Dict[str, Any], uid: str) -> Dict[str, Any]:
    """Return basic, non-sensitive user profile fields."""

    return {
        "uid": data.get("uid") or uid,
        "email": data.get("email", ""),
        "createdAt": _iso(data.get("createdAt")),
        "lastSeen": _iso(data.get("lastSeen")),
        "isOnline": bool(data.get("isOnline", False)),
    }


def _parts_from_chat_id(chat_id: str) -> List[str]:
    return chat_id.split("_")


# ---------------------------------------------------------------------------
# Users / presence
# ---------------------------------------------------------------------------


def sync_user_profile(uid: str, email: Optional[str], db: Any = None) -> Dict[str, Any]:
    """Create or update a user's Firestore profile; return basic info."""

    db = db or get_db()
    user_ref = db.collection(USERS_COLLECTION).document(uid)
    snap = user_ref.get()
    existing = snap.to_dict() if snap.exists else {}

    payload: Dict[str, Any] = {
        "uid": uid,
        "email": email or existing.get("email", ""),
        "lastSeen": SERVER_TIMESTAMP,
        "isOnline": True,
    }
    # Only set createdAt once, on first creation.
    if not snap.exists or not existing.get("createdAt"):
        payload["createdAt"] = SERVER_TIMESTAMP

    user_ref.set(payload, merge=True)
    return serialize_user((user_ref.get().to_dict() or {}), uid)


def list_users_excluding(exclude_uid: str, db: Any = None) -> List[Dict[str, Any]]:
    """Return all registered users except the current user."""

    db = db or get_db()
    users: List[Dict[str, Any]] = []
    for doc in db.collection(USERS_COLLECTION).stream():
        if doc.id == exclude_uid:
            continue
        data = doc.to_dict() or {}
        if data.get("uid") == exclude_uid:
            continue
        users.append(serialize_user(data, doc.id))
    users.sort(key=lambda u: (u.get("createdAt") or "", (u.get("email") or "").lower()))
    return users


def set_user_presence(uid: str, online: bool, db: Any = None) -> None:
    """Update a user's online status and lastSeen timestamp."""

    db = db or get_db()
    db.collection(USERS_COLLECTION).document(uid).set(
        {"isOnline": online, "lastSeen": SERVER_TIMESTAMP},
        merge=True,
    )


# ---------------------------------------------------------------------------
# Conversations
# ---------------------------------------------------------------------------


def assert_conversation_member(chat_id: str, uid: str, db: Any = None) -> List[str]:
    """Verify the user belongs to the conversation; return participants.

    If the conversation document exists, the stored `participants` array is
    authoritative. If it does not exist yet, we verify that the caller is
    one of the two UIDs encoded in the deterministic chat ID (and that the
    ID matches `generate_chat_id`). Raises `ConversationAccessError`
    otherwise. No data is returned to a non-member.
    """

    db = db or get_db()
    chat_id = (chat_id or "").strip()
    conv_ref = db.collection(CONVERSATIONS_COLLECTION).document(chat_id)
    snap = conv_ref.get()

    if snap.exists:
        participants = list((snap.to_dict() or {}).get("participants", []))
        if uid not in participants:
            raise ConversationAccessError(
                "You are not a participant in this conversation."
            )
        return sorted(participants)

    parts = _parts_from_chat_id(chat_id)
    if len(parts) != 2 or uid not in parts or parts[0] == parts[1]:
        raise ConversationAccessError(
            "You are not a participant in this conversation."
        )
    try:
        if generate_chat_id(parts[0], parts[1]) != chat_id:
            raise ConversationAccessError(
                "Invalid conversation ID for this user."
            )
    except ValueError as exc:
        raise ConversationAccessError("Invalid conversation ID.") from exc
    return sorted(parts)


def get_or_create_conversation(
    chat_id: str, sender_uid: str, db: Any = None
) -> List[str]:
    """Get an existing conversation or create it once; return participants.

    Verifies the sender is a participant. Because the chat ID is derived
    from sorted UIDs, creating a conversation twice for the same pair writes
    the same document ID (no duplicates). `set` with a fresh doc is only
    used when the document does not already exist.
    """

    db = db or get_db()
    chat_id = (chat_id or "").strip()
    conv_ref = db.collection(CONVERSATIONS_COLLECTION).document(chat_id)
    snap = conv_ref.get()

    if snap.exists:
        participants = list((snap.to_dict() or {}).get("participants", []))
        if sender_uid not in participants:
            raise ConversationAccessError(
                "You are not a participant in this conversation."
            )
        return sorted(participants)

    parts = _parts_from_chat_id(chat_id)
    if len(parts) != 2 or sender_uid not in parts or parts[0] == parts[1]:
        raise ConversationAccessError(
            "Invalid conversation ID or you are not a participant."
        )
    try:
        if generate_chat_id(parts[0], parts[1]) != chat_id:
            raise ConversationAccessError("Invalid conversation ID.")
    except ValueError as exc:
        raise ConversationAccessError("Invalid conversation ID.") from exc

    participants = sorted(parts)
    conv_ref.set(
        {
            "participants": participants,
            "createdAt": SERVER_TIMESTAMP,
            "lastMessage": None,
            "updatedAt": SERVER_TIMESTAMP,
        }
    )
    return participants


# ---------------------------------------------------------------------------
# Messages
# ---------------------------------------------------------------------------


def save_message(
    chat_id: str,
    sender_uid: str,
    text: Any,
    db: Any = None,
    max_length: int = MAX_MESSAGE_LENGTH,
) -> Tuple[Dict[str, Any], List[str]]:
    """Validate, persist a message, update conversation; return (message, participants).

    The sender is the verified Firebase UID (never trusted from the client).
    The message is written to Firestore with a server timestamp BEFORE any
    real-time delivery. The conversation is created once if needed; no
    duplicate conversations for the same pair.
    """

    db = db or get_db()
    chat_id = (chat_id or "").strip()
    cleaned = validate_message_text(text, max_length=max_length)

    participants = get_or_create_conversation(chat_id, sender_uid, db=db)

    conv_ref = db.collection(CONVERSATIONS_COLLECTION).document(chat_id)
    msg_ref = conv_ref.collection(MESSAGES_COLLECTION).document()

    msg_ref.set(
        {
            "senderId": sender_uid,
            "text": cleaned,
            "createdAt": SERVER_TIMESTAMP,
        }
    )

    conv_ref.update(
        {
            "lastMessage": {
                "text": cleaned,
                "senderId": sender_uid,
                "createdAt": SERVER_TIMESTAMP,
            },
            "updatedAt": SERVER_TIMESTAMP,
        }
    )

    saved = msg_ref.get().to_dict() or {}
    message = serialize_message(saved, msg_ref.id, chat_id)
    return message, participants


def get_messages(
    chat_id: str,
    uid: str,
    limit: int = 50,
    db: Any = None,
) -> List[Dict[str, Any]]:
    """Return messages for a conversation in chronological order.

    Verifies conversation membership first. `limit` caps the number of most
    recent messages; results are returned oldest -> newest.
    """

    db = db or get_db()
    chat_id = (chat_id or "").strip()
    assert_conversation_member(chat_id, uid, db=db)

    conv_ref = db.collection(CONVERSATIONS_COLLECTION).document(chat_id)
    query = (
        conv_ref.collection(MESSAGES_COLLECTION)
        .order_by("createdAt", direction=firestore.Query.ASCENDING)
        .limit(int(limit))
    )

    messages: List[Dict[str, Any]] = []
    for doc in query.stream():
        messages.append(serialize_message(doc.to_dict() or {}, doc.id, chat_id))
    return messages
