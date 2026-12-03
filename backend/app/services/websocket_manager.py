"""Simple in-memory WebSocket connection manager.

This implementation keeps active connections in process memory. It is
intended for a SINGLE backend instance. If you scale to multiple worker
processes or multiple server instances, a user's connections may live on
different instances and cross-instance delivery will not work. For
horizontal scaling, replace this manager with a shared pub/sub layer (e.g.
Redis) behind the same interface. The requirements for this project keep it
simple and single-instance.
"""

from __future__ import annotations

from typing import Dict, Iterable, List, Optional, Set

from fastapi import WebSocket

Event = dict


class ConnectionManager:
    """Tracks active WebSocket connections grouped by verified user UID."""

    def __init__(self) -> None:
        # user_id -> set of active WebSocket connections (multiple tabs allowed)
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        """Register an already-accepted WebSocket for a verified user."""

        self.active_connections.setdefault(user_id, set()).add(websocket)

    async def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        """Remove a WebSocket; drop the user entry when no connections remain."""

        connections = self.active_connections.get(user_id)
        if not connections:
            return
        connections.discard(websocket)
        if not connections:
            self.active_connections.pop(user_id, None)

    def is_online(self, user_id: str) -> bool:
        """Whether the user has at least one active connection."""

        return bool(self.active_connections.get(user_id))

    def online_users(self) -> List[str]:
        """List user IDs with at least one active connection."""

        return [uid for uid, conns in self.active_connections.items() if conns]

    def get_connections(self, user_id: str) -> Set[WebSocket]:
        return self.active_connections.get(user_id, set())

    async def send_to_user(self, user_id: str, event: Event) -> None:
        """Send an event to every active connection for a user.

        Offline users are handled gracefully: if the user has no active
        connection, this is a no-op. Broken sockets are skipped.
        """

        connections = list(self.active_connections.get(user_id, set()))
        for websocket in connections:
            try:
                await websocket.send_json(event)
            except Exception:  # noqa: BLE001 - a dying socket must not break delivery
                # Leave cleanup to the disconnect handler; don't crash callers.
                continue

    async def send_to_users(
        self,
        user_ids: Iterable[str],
        event: Event,
        exclude_user_ids: Optional[Iterable[str]] = None,
    ) -> None:
        """Send an event to several users, optionally excluding some."""

        exclude = set(exclude_user_ids or [])
        for user_id in set(user_ids):
            if user_id in exclude:
                continue
            await self.send_to_user(user_id, event)

    async def broadcast(
        self,
        event: Event,
        exclude_user_ids: Optional[Iterable[str]] = None,
    ) -> None:
        """Send an event to all connected users, optionally excluding some."""

        exclude = set(exclude_user_ids or [])
        for user_id in list(self.active_connections.keys()):
            if user_id in exclude:
                continue
            await self.send_to_user(user_id, event)
