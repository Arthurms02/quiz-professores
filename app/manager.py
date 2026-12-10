import asyncio
from collections import defaultdict

from fastapi import WebSocket, WebSocketDisconnect


class ConnectionManager:
    def __init__(self) -> None:
        self.connections: dict[str, dict[tuple[str, str], WebSocket]] = defaultdict(dict)
        self.send_locks: dict[WebSocket, asyncio.Lock] = {}

    def register(self, room_code: str, role: str, identifier: str, websocket: WebSocket) -> WebSocket | None:
        key = (role, identifier)
        old = self.connections[room_code].get(key)
        self.connections[room_code][key] = websocket
        self.send_locks[websocket] = asyncio.Lock()
        return old

    def is_current(self, room_code: str, role: str, identifier: str, websocket: WebSocket) -> bool:
        return self.connections.get(room_code, {}).get((role, identifier)) is websocket

    def unregister(self, room_code: str, role: str, identifier: str, websocket: WebSocket) -> bool:
        key = (role, identifier)
        if not self.is_current(room_code, role, identifier, websocket):
            self.send_locks.pop(websocket, None)
            return False
        self.connections[room_code].pop(key)
        self.send_locks.pop(websocket, None)
        if not self.connections[room_code]:
            self.connections.pop(room_code, None)
        return True

    async def send(self, websocket: WebSocket, message: dict) -> bool:
        lock = self.send_locks.get(websocket)
        if lock is None:
            return False
        try:
            async with lock:
                await asyncio.wait_for(websocket.send_json(message), timeout=2.0)
            return True
        except (OSError, RuntimeError, WebSocketDisconnect, asyncio.TimeoutError):
            return False

    async def broadcast(self, room_code: str, message: dict, exclude: WebSocket | None = None) -> None:
        sockets = [
            socket for socket in self.connections.get(room_code, {}).values() if socket is not exclude
        ]
        if sockets:
            await asyncio.gather(*(self.send(socket, message) for socket in sockets))


manager = ConnectionManager()
