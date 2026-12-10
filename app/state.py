import asyncio
import secrets
import string
from dataclasses import dataclass, field
from time import monotonic
from uuid import UUID

from app.models import Player, Question, Room


@dataclass
class Answer:
    indice_opcao: int
    elapsed_seconds: float
    points: int


@dataclass
class RoomState:
    code: str
    questions: list[Question] = field(default_factory=list)
    players: dict[UUID, Player] = field(default_factory=dict)
    phase: str = "lobby"
    current_index: int = -1
    started_at: float | None = None
    deadline: float | None = None
    answers: dict[UUID, Answer] = field(default_factory=dict)
    timer_task: asyncio.Task[None] | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def summary(self) -> Room:
        return Room(
            code=self.code,
            phase=self.phase,
            question_count=len(self.questions),
            player_count=len(self.players),
        )

    def leaderboard(self) -> list[dict[str, str | int]]:
        ranked = sorted(
            self.players.values(),
            key=lambda player: (-player.score, player.nickname.casefold(), str(player.id)),
        )
        return [
            {"nickname": player.nickname, "score": player.score, "posicao": position}
            for position, player in enumerate(ranked, start=1)
        ]

    def remaining_seconds(self) -> float:
        return max(0.0, self.deadline - monotonic()) if self.deadline is not None else 0.0


class GameState:
    def __init__(self) -> None:
        self.rooms: dict[str, RoomState] = {}
        self.teacher_sessions: set[str] = set()
        self.lock = asyncio.Lock()

    async def create_room(self) -> RoomState:
        alphabet = string.ascii_uppercase + string.digits
        async with self.lock:
            while True:
                code = "".join(secrets.choice(alphabet) for _ in range(6))
                if code not in self.rooms:
                    room = RoomState(code=code)
                    self.rooms[code] = room
                    return room

    async def create_teacher_session(self) -> str:
        token = secrets.token_urlsafe(32)
        async with self.lock:
            self.teacher_sessions.add(token)
        return token

    def is_teacher_session(self, token: str) -> bool:
        return token in self.teacher_sessions


state = GameState()
