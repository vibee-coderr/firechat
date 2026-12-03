"""FireChat FastAPI application.

Architecture:

    React frontend
      |  HTTP REST (authenticated with Firebase ID tokens)
      |  Persistent WebSocket (/ws/chat, auth via first event)
      v
    FastAPI
      |  Firebase Admin SDK (verify ID tokens; server-privileged Firestore)
      v
    Firebase Authentication + Cloud Firestore

Real-time messaging is handled ONLY over WebSockets. The frontend never
reads or writes Firestore directly. All message storage/retrieval goes
through FastAPI. The in-memory WebSocket manager targets a SINGLE backend
instance (see `services/websocket_manager.py`).
"""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from starlette.websockets import WebSocketState

from .config import get_settings
from .routers import messages, users
from .services import chat_service
from .services.firebase import (
    FirebaseConfigurationError,
    InvalidFirebaseTokenError,
    extract_identity,
    initialize_firebase,
    verify_firebase_token,
)
from .services.websocket_manager import ConnectionManager

# Single shared in-memory connection manager (single backend instance).
connection_manager = ConnectionManager()


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize Firebase Admin at startup without crashing if unconfigured.

    If Firebase is not yet configured, we log a clear message; endpoints
    that need Firebase return 503 with guidance. `GET /api/health` still
    responds. Nothing is claimed to work before credentials are set.
    """

    settings = get_settings()
    try:
        initialize_firebase()
        print("[FireChat] Firebase Admin initialized.")
    except FirebaseConfigurationError as exc:
        print(f"[FireChat] Firebase not initialized: {exc}")
    yield


app = FastAPI(
    title="FireChat API",
    version="1.0.0",
    description=(
        "Real-time one-to-one messaging backend. Firebase Authentication + "
        "Firestore via Firebase Admin; real-time delivery over WebSockets."
    ),
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------

settings = get_settings()
allowed_origins = [settings.frontend_url] if settings.frontend_url else []
# Explicitly never use "*" with credentials. Production: set FRONTEND_URL.
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

app.include_router(users.router)
app.include_router(messages.router)


@app.get("/api/health", tags=["health"])
async def health() -> Dict[str, str]:
    """Liveness check. Does not require Firebase credentials."""

    return {"status": "ok", "service": "firechat-api"}


# ---------------------------------------------------------------------------
# WebSocket helpers
# ---------------------------------------------------------------------------


async def _send_json(websocket: WebSocket, event: Dict[str, Any]) -> None:
    try:
        if websocket.client_state == WebSocketState.CONNECTED:
            await websocket.send_json(event)
    except Exception:  # noqa: BLE001 - socket may have closed
        pass


async def _send_error(
    websocket: WebSocket, code: str, message: str, **extra: Any
) -> None:
    """Send a consistent error event. Never includes tokens or secrets."""

    await _send_json(
        websocket, {"type": "error", "code": code, "message": message, **extra}
    )


def _parse_json(raw: str) -> Optional[Dict[str, Any]]:
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return None
    if not isinstance(data, dict):
        return None
    return data


async def _handle_message_event(
    websocket: WebSocket, user_uid: str, event: Dict[str, Any]
) -> None:
    """Validate, persist, then deliver a message. Sender = verified UID."""

    chat_id = event.get("chatId")
    text = event.get("text")

    if not isinstance(chat_id, str) or not chat_id.strip():
        await _send_error(websocket, "INVALID_MESSAGE", "chatId is required.")
        return

    try:
        message, participants = chat_service.save_message(
            chat_id=chat_id.strip(),
            sender_uid=user_uid,  # verified token identity; never trust frontend
            text=text,
            max_length=get_settings().max_message_length,
        )
    except chat_service.InvalidMessageError as exc:
        await _send_error(websocket, "INVALID_MESSAGE", str(exc))
        return
    except chat_service.ConversationAccessError as exc:
        await _send_error(websocket, "FORBIDDEN", str(exc))
        return
    except FirebaseConfigurationError as exc:
        await _send_error(websocket, "FIREBASE_NOT_CONFIGURED", str(exc))
        return
    except Exception:  # noqa: BLE001
        await _send_error(websocket, "MESSAGE_FAILED", "Could not save message.")
        return

    # Message was saved successfully BEFORE delivery.
    outgoing = {"type": "message", **message}
    await connection_manager.send_to_users(participants, outgoing)
    # Offline recipients: send_to_user is a no-op; message remains in Firestore.


async def _handle_typing_event(
    websocket: WebSocket, user_uid: str, event: Dict[str, Any]
) -> None:
    """Validate membership and relay typing to other participants."""

    chat_id = event.get("chatId")
    is_typing = bool(event.get("isTyping", False))

    if not isinstance(chat_id, str) or not chat_id.strip():
        await _send_error(websocket, "INVALID_TYPING", "chatId is required.")
        return

    try:
        participants = chat_service.assert_conversation_member(
            chat_id.strip(), user_uid
        )
    except chat_service.ConversationAccessError as exc:
        await _send_error(websocket, "FORBIDDEN", str(exc))
        return
    except FirebaseConfigurationError as exc:
        await _send_error(websocket, "FIREBASE_NOT_CONFIGURED", str(exc))
        return
    except Exception:  # noqa: BLE001
        await _send_error(websocket, "TYPING_FAILED", "Could not process typing.")
        return

    recipients = [p for p in participants if p != user_uid]
    await connection_manager.send_to_users(
        recipients,
        {
            "type": "typing",
            "chatId": chat_id.strip(),
            "userId": user_uid,
            "isTyping": is_typing,
        },
    )


# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------


@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket) -> None:
    """Real-time chat WebSocket.

    Flow:
      1. Client connects (no token in query string).
      2. Client immediately sends `{"type": "auth", "token": "<FIREBASE_ID_TOKEN>"}`.
      3. We verify the token via Firebase Admin. Unauthenticated connections
         are rejected. The token is never logged.
      4. We register the connection under the verified UID, mark online,
         send `auth_success`, and broadcast presence.
      5. Client sends `message` / `typing` events; server validates
         membership, persists messages, and delivers only to participants.
    """

    await websocket.accept()
    user_uid: Optional[str] = None
    manager = connection_manager
    settings = get_settings()

    try:
        # ---- Authentication: first event must be `auth` ----------------
        try:
            raw_auth = await asyncio.wait_for(
                websocket.receive_text(), timeout=settings.ws_auth_timeout_seconds
            )
        except asyncio.TimeoutError:
            await _send_error(
                websocket, "AUTH_TIMEOUT", "Authentication timed out. Send an auth event."
            )
            await websocket.close(code=1008)
            return

        auth_event = _parse_json(raw_auth)
        if auth_event is None:
            await _send_error(websocket, "BAD_JSON", "First message must be JSON.")
            await websocket.close(code=1008)
            return

        if auth_event.get("type") != "auth":
            await _send_error(
                websocket,
                "AUTH_REQUIRED",
                'First message must be {"type":"auth","token":"<FIREBASE_ID_TOKEN>"}.',
            )
            await websocket.close(code=1008)
            return

        token = auth_event.get("token")
        if not isinstance(token, str) or not token.strip():
            await _send_error(websocket, "AUTH_REQUIRED", "Missing auth token.")
            await websocket.close(code=1008)
            return

        try:
            decoded = verify_firebase_token(token)  # token not logged
        except FirebaseConfigurationError as exc:
            await _send_error(websocket, "FIREBASE_NOT_CONFIGURED", str(exc))
            await websocket.close(code=1011)
            return
        except InvalidFirebaseTokenError as exc:
            await _send_error(websocket, "UNAUTHORIZED", str(exc))
            await websocket.close(code=1008)
            return

        identity = extract_identity(decoded)
        user_uid = identity.get("uid")
        if not user_uid:
            await _send_error(
                websocket, "UNAUTHORIZED", "Could not determine user from token."
            )
            await websocket.close(code=1008)
            return

        # ---- Register connection + presence ---------------------------
        await manager.connect(user_uid, websocket)
        try:
            chat_service.set_user_presence(user_uid, True)
        except Exception:  # noqa: BLE001 - presence must not break the socket
            pass

        await _send_json(websocket, {"type": "auth_success", "userId": user_uid})
        await manager.broadcast(
            {"type": "presence", "userId": user_uid, "status": "online"},
            exclude_user_ids={user_uid},
        )

        # ---- Main event loop ------------------------------------------
        while True:
            raw = await websocket.receive_text()
            event = _parse_json(raw)
            if event is None:
                await _send_error(websocket, "BAD_JSON", "Message must be a JSON object.")
                continue

            event_type = event.get("type")

            if event_type == "message":
                await _handle_message_event(websocket, user_uid, event)
            elif event_type == "typing":
                await _handle_typing_event(websocket, user_uid, event)
            elif event_type == "auth":
                # Already authenticated; ignore re-auth without re-logging token.
                await _send_json(
                    websocket, {"type": "auth_success", "userId": user_uid}
                )
            else:
                await _send_error(
                    websocket,
                    "UNKNOWN_EVENT",
                    f"Unknown event type: {event_type!r}.",
                )

    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001 - never leak internals; try to notify
        try:
            await _send_error(websocket, "SERVER_ERROR", "Unexpected server error.")
        except Exception:  # noqa: BLE001
            pass
    finally:
        if user_uid:
            was_online = manager.is_online(user_uid)
            await manager.disconnect(user_uid, websocket)
            still_online = manager.is_online(user_uid)
            if was_online and not still_online:
                try:
                    chat_service.set_user_presence(user_uid, False)
                except Exception:  # noqa: BLE001
                    pass
                try:
                    await manager.broadcast(
                        {"type": "presence", "userId": user_uid, "status": "offline"},
                        exclude_user_ids={user_uid},
                    )
                except Exception:  # noqa: BLE001
                    pass
