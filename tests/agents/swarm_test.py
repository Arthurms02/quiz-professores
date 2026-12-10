#!/usr/bin/env python3
"""Async teacher/student swarm for the classroom quiz WebSocket protocol."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import random
import statistics
import sys
from dataclasses import dataclass, field
from time import monotonic, perf_counter_ns
from typing import Any, Callable
from urllib.parse import quote, urlsplit, urlunsplit

import httpx
import websockets
from rich.console import Console
from rich.panel import Panel
from rich.table import Table


console = Console()
BASE_PROFILES = ["quick", "slow", "random", "chaotic_duplicate", "chaotic_disconnect"]


class SwarmFailure(RuntimeError):
    pass


@dataclass
class Check:
    name: str
    passed: bool
    detail: str


class Checks:
    def __init__(self) -> None:
        self.items: list[Check] = []

    def add(self, name: str, passed: bool, detail: str) -> None:
        self.items.append(Check(name, passed, detail))

    def require(self, name: str, passed: bool, detail: str) -> None:
        self.add(name, passed, detail)
        if not passed:
            raise SwarmFailure(f"{name}: {detail}")


class EventLog:
    """A small broadcast log so checks can wait without consuming events."""

    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []
        self.condition = asyncio.Condition()

    async def publish(self, event: dict[str, Any]) -> None:
        async with self.condition:
            self.events.append(event)
            self.condition.notify_all()

    async def wait_for(
        self,
        predicate: Callable[[dict[str, Any]], bool],
        *,
        after: int = 0,
        timeout: float = 10.0,
    ) -> tuple[int, dict[str, Any]]:
        async def find() -> tuple[int, dict[str, Any]]:
            async with self.condition:
                while True:
                    for index in range(after, len(self.events)):
                        event = self.events[index]
                        if predicate(event):
                            return index + 1, event
                    await self.condition.wait()

        try:
            return await asyncio.wait_for(find(), timeout)
        except asyncio.TimeoutError as error:
            tail = [
                {
                    "event": event.get("event"),
                    "question_id": event.get("question_id") or event.get("question", {}).get("id"),
                    "code": event.get("code"),
                }
                for event in self.events[-8:]
            ]
            raise TimeoutError(
                f"Timeout após {timeout:.1f}s aguardando evento; "
                f"total recebido={len(self.events)}, últimos eventos={tail}"
            ) from error

    async def wait_until(
        self,
        predicate: Callable[[list[dict[str, Any]]], bool],
        *,
        timeout: float = 10.0,
    ) -> list[dict[str, Any]]:
        async def find() -> list[dict[str, Any]]:
            async with self.condition:
                while not predicate(self.events):
                    await self.condition.wait()
                return list(self.events)

        return await asyncio.wait_for(find(), timeout)


def websocket_base(http_url: str) -> str:
    parts = urlsplit(http_url.rstrip("/"))
    scheme = "wss" if parts.scheme == "https" else "ws"
    return urlunsplit((scheme, parts.netloc, parts.path.rstrip("/"), "", ""))


def make_question_plan(seconds: int) -> list[dict[str, Any]]:
    return [
        {
            "enunciado": "Geografia: qual é a capital do Brasil?",
            "opcoes": ["Salvador", "Brasília", "Curitiba", "Recife"],
            "indice_correto": 1,
            "tempo_limite": seconds,
        },
        {
            "enunciado": "Ciências: qual planeta é conhecido como planeta vermelho?",
            "opcoes": ["Vênus", "Júpiter", "Marte", "Saturno", "Mercúrio"],
            "indice_correto": 2,
            "tempo_limite": seconds + 1,
        },
        {
            "enunciado": "Matemática: quanto é 6 × 7?",
            "opcoes": ["42", "36", "48", "56"],
            "indice_correto": 0,
            "tempo_limite": seconds + 2,
        },
    ]


@dataclass
class TeacherAgent:
    api_url: str
    username: str
    password: str
    ws_base: str = field(init=False)
    token: str | None = None
    room_code: str | None = None
    socket: Any = None
    reader_task: asyncio.Task[None] | None = None
    log: EventLog = field(default_factory=EventLog)
    room_state: dict[str, Any] | None = None
    question_ids: list[str] = field(default_factory=list)
    final_ranking: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.api_url = self.api_url.rstrip("/")
        self.ws_base = websocket_base(self.api_url)

    async def login_and_create_room(self, client: httpx.AsyncClient, plan: list[dict[str, Any]]) -> None:
        response = await client.post("/auth/login", json={"username": self.username, "password": self.password})
        response.raise_for_status()
        self.token = response.json()["token"]

        response = await client.post("/rooms", headers={"Authorization": f"Bearer {self.token}"})
        response.raise_for_status()
        self.room_code = response.json()["code"]

        for question in plan:
            response = await client.post(
                f"/rooms/{self.room_code}/questions",
                headers={"Authorization": f"Bearer {self.token}"},
                json=question,
            )
            response.raise_for_status()
            self.question_ids.append(response.json()["id"])

    async def connect(self) -> None:
        assert self.room_code and self.token
        # This app names the authenticated host role "teacher" (not "host").
        url = f"{self.ws_base}/ws/{quote(self.room_code, safe='')}/teacher/{quote(self.token, safe='')}"
        self.socket = await websockets.connect(url)
        self.reader_task = asyncio.create_task(self._read_events(), name="teacher-websocket-reader")
        _, snapshot = await self.log.wait_for(lambda event: event.get("event") == "room_state", timeout=10)
        self.room_state = snapshot

    async def _read_events(self) -> None:
        try:
            async for raw in self.socket:
                try:
                    await self.log.publish(json.loads(raw))
                except json.JSONDecodeError:
                    await self.log.publish({"event": "_invalid_json", "raw": raw})
        except websockets.exceptions.ConnectionClosed:
            return

    async def start_and_run(self, students: list[StudentAgent], checks: Checks) -> None:
        assert self.socket and self.room_code
        expected_nicknames = {student.nickname for student in students}
        await self.log.wait_until(
            lambda events: expected_nicknames.issubset(
                {event.get("nickname") for event in events if event.get("event") == "player_joined"}
            ),
            timeout=15,
        )
        checks.add("alunos no lobby", True, f"{len(expected_nicknames)} apelidos únicos recebidos pelo professor")

        start_after = len(self.log.events)
        await self.socket.send(json.dumps({"event": "start_game"}))
        cursor, current = await self.log.wait_for(lambda event: event.get("event") == "question_started", after=start_after)

        for round_number in range(1, 4):
            question_id = current["question"]["id"]
            leaked = "indice_correto" in current.get("question", {})
            checks.require(
                f"gabarito oculto para alunos na questão {round_number}",
                not leaked,
                "question_started não deve expor indice_correto",
            )
            for student in students:
                # A bot in the disconnect profile deliberately drops its transport
                # during round 2, so it must not be awaited in later rounds.
                if student.disconnected:
                    continue
                student_cursor, student_event = await student.log.wait_for(
                    lambda event, qid=question_id: event.get("event") == "question_started"
                    and event.get("question", {}).get("id") == qid,
                    timeout=10,
                )
                del student_cursor
                student_leaked = "indice_correto" in student_event.get("question", {})
                checks.require(
                    f"{student.nickname} recebeu questão {round_number} sem gabarito",
                    not student_leaked,
                    "indice_correto ausente no payload público",
                )

            _, results = await self.log.wait_for(
                lambda event, qid=question_id: event.get("event") == "question_results"
                and event.get("question_id") == qid,
                after=cursor,
                timeout=current["question"]["tempo_limite"] + 8,
            )
            cursor, leaderboard = await self.log.wait_for(
                lambda event: event.get("event") == "leaderboard",
                after=cursor,
                timeout=5,
            )
            checks.add(
                f"resultados da questão {round_number}",
                0 <= results.get("total_respostas", -1) <= len(students),
                f"{results.get('total_respostas', 0)} respostas processadas",
            )

            await self.socket.send(json.dumps({"event": "next_question"}))
            cursor, next_event = await self.log.wait_for(
                lambda event: event.get("event") == ("question_started" if round_number < 3 else "game_over"),
                after=cursor,
                timeout=10,
            )
            if round_number < 3:
                current = next_event
                continue

            self.final_ranking = next_event.get("ranking", [])
            final_board = leaderboard.get("ranking", [])
            checks.require(
                "leaderboard e game_over coincidem",
                self.final_ranking == final_board,
                "o ranking final deve ser igual nos dois eventos",
            )

    async def close(self) -> None:
        if self.socket is not None:
            try:
                await self.socket.close()
            except Exception:
                pass
        if self.reader_task and not self.reader_task.done():
            self.reader_task.cancel()
            await asyncio.gather(self.reader_task, return_exceptions=True)


@dataclass
class StudentAgent:
    nickname: str
    profile: str
    room_code: str
    ws_base: str
    answer_keys: dict[str, int]
    seed: int
    socket: Any = None
    reader_task: asyncio.Task[None] | None = None
    response_tasks: set[asyncio.Task[None]] = field(default_factory=set)
    log: EventLog = field(default_factory=EventLog)
    player_id: str | None = None
    pending_sent: dict[str, float] = field(default_factory=dict)
    pending_sent_ns: dict[str, int] = field(default_factory=dict)
    sent_at: dict[str, float] = field(default_factory=dict)
    answer_acks: dict[str, dict[str, Any]] = field(default_factory=dict)
    latencies_ms: list[float] = field(default_factory=list)
    disconnected: bool = False
    response_errors: list[str] = field(default_factory=list)

    async def connect(self) -> None:
        url = f"{self.ws_base}/ws/{quote(self.room_code, safe='')}/player/{quote(self.nickname, safe='')}"
        self.socket = await websockets.connect(url)
        self.reader_task = asyncio.create_task(self._read_events(), name=f"{self.nickname}-websocket-reader")
        _, joined = await self.log.wait_for(lambda event: event.get("event") == "player_joined", timeout=10)
        self.player_id = joined["player_id"]
        await self.log.wait_for(lambda event: event.get("event") == "room_state", timeout=10)

    async def _read_events(self) -> None:
        try:
            async for raw in self.socket:
                try:
                    event = json.loads(raw)
                except json.JSONDecodeError:
                    await self.log.publish({"event": "_invalid_json", "raw": raw})
                    continue
                await self.log.publish(event)
                if event.get("event") == "answer_received":
                    question_id = event.get("question_id")
                    self.answer_acks[question_id] = event
                    started = self.pending_sent.get(question_id)
                    if started is not None:
                        started_ns = self.pending_sent_ns.get(question_id)
                        if started_ns is not None:
                            self.latencies_ms.append((perf_counter_ns() - started_ns) / 1_000_000)
                elif event.get("event") == "error":
                    self.response_errors.append(str(event.get("code", "unknown")))
                elif event.get("event") == "question_started":
                    task = asyncio.create_task(self._respond(event), name=f"{self.nickname}-answer-{event['numero']}")
                    self.response_tasks.add(task)
                    task.add_done_callback(self.response_tasks.discard)
        except websockets.exceptions.ConnectionClosed:
            return
        finally:
            if self.profile == "chaotic_disconnect":
                self.disconnected = True

    async def _respond(self, event: dict[str, Any]) -> None:
        question = event["question"]
        question_id = question["id"]
        round_number = int(event["numero"])
        remaining = max(0.1, float(event.get("tempo_restante", question["tempo_limite"])))
        rng = random.Random(f"{self.seed}:{self.nickname}:{question_id}")

        if self.profile == "chaotic_disconnect" and round_number == 2:
            await asyncio.sleep(min(0.5, remaining / 4))
            # Abort the transport to mimic a sudden network loss, not a graceful logout.
            transport = getattr(self.socket, "transport", None)
            if transport is not None:
                transport.abort()
            else:
                await self.socket.close()
            self.disconnected = True
            return

        correct_index = self.answer_keys[question_id]
        force_correct = round_number == 1 and self.profile in ("quick", "slow")
        likely_correct = force_correct or rng.random() < 0.90
        if self.profile == "random":
            selected_index = rng.randrange(len(question["opcoes"]))
        elif likely_correct:
            selected_index = correct_index
        else:
            incorrect = [index for index in range(len(question["opcoes"])) if index != correct_index]
            selected_index = rng.choice(incorrect)

        if self.profile == "quick":
            delay = rng.uniform(0.5, min(2.0, max(0.5, remaining * 0.35)))
        elif self.profile == "slow":
            delay = max(0.1, remaining - rng.uniform(1.1, 1.6))
        elif self.profile == "random":
            delay = rng.uniform(0.1, min(3.0, max(0.2, remaining * 0.55)))
        else:
            delay = rng.uniform(0.2, 1.0)

        await asyncio.sleep(min(delay, max(0.1, remaining - 0.15)))
        if self.socket is None or self.socket.state.name != "OPEN":
            return

        message = {"event": "submit_answer", "question_id": question_id, "indice_opcao": selected_index}
        sent_at = monotonic()
        self.sent_at[question_id] = sent_at
        self.pending_sent[question_id] = sent_at
        self.pending_sent_ns[question_id] = perf_counter_ns()
        try:
            await self.socket.send(json.dumps(message))
            if self.profile == "chaotic_duplicate" and round_number == 1:
                await asyncio.sleep(0.12)
                await self.socket.send(json.dumps(message))
        except websockets.exceptions.ConnectionClosed:
            self.response_errors.append("connection_closed_before_answer")

    async def close(self) -> None:
        pending = [task for task in self.response_tasks if not task.done()]
        for task in pending:
            task.cancel()
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)
        if self.socket is not None and not self.disconnected:
            try:
                await self.socket.close()
            except Exception:
                pass
        if self.reader_task and not self.reader_task.done():
            self.reader_task.cancel()
            await asyncio.gather(self.reader_task, return_exceptions=True)


async def duplicate_nickname_probe(ws_base: str, room_code: str, nickname: str) -> dict[str, Any]:
    url = f"{ws_base}/ws/{quote(room_code, safe='')}/player/{quote(nickname, safe='')}"
    async with await websockets.connect(url) as socket:
        raw = await asyncio.wait_for(socket.recv(), timeout=5)
        return json.loads(raw)


def assign_students(
    count: int,
    room_code: str,
    ws_base: str,
    answer_keys: dict[str, int],
    seed: int,
) -> list[StudentAgent]:
    rng = random.Random(seed)
    profiles = list(BASE_PROFILES)
    profiles.extend(rng.choice(BASE_PROFILES) for _ in range(count - len(profiles)))
    rng.shuffle(profiles)
    return [
        StudentAgent(
            nickname=f"Aluno_{index + 1:03d}",
            profile=profile,
            room_code=room_code,
            ws_base=ws_base,
            answer_keys=answer_keys,
            seed=seed,
        )
        for index, profile in enumerate(profiles)
    ]


async def run_swarm(
    args: argparse.Namespace,
    checks: Checks,
    students: list[StudentAgent],
) -> list[dict[str, Any]]:
    plan = make_question_plan(args.question_seconds)
    teacher = TeacherAgent(
        args.url,
        os.getenv("ADMIN_USERNAME", "admin"),
        os.getenv("ADMIN_PASSWORD", "1234"),
    )
    try:
        async with httpx.AsyncClient(base_url=args.url.rstrip("/"), timeout=15) as client:
            await teacher.login_and_create_room(client, plan)
        checks.add("login e preparação", True, "token, sala e três questões criados")
        assert teacher.room_code
        answer_keys = {question_id: plan[index]["indice_correto"] for index, question_id in enumerate(teacher.question_ids)}
        students.extend(assign_students(args.players, teacher.room_code, teacher.ws_base, answer_keys, args.seed))

        await teacher.connect()
        connect_results = await asyncio.gather(*(student.connect() for student in students), return_exceptions=True)
        failures = [result for result in connect_results if isinstance(result, BaseException)]
        checks.require(
            "conexão simultânea dos alunos",
            not failures,
            f"{len(students) - len(failures)}/{len(students)} conectaram" + (f"; {failures[0]}" if failures else ""),
        )

        duplicate_event = await duplicate_nickname_probe(teacher.ws_base, teacher.room_code, students[0].nickname)
        duplicate_probe_ok = duplicate_event.get("event") == "error" and duplicate_event.get("code") == "duplicate_nickname"
        checks.require(
            "nickname duplicado rejeitado",
            duplicate_probe_ok,
            f"evento recebido: {duplicate_event.get('code', duplicate_event.get('event'))}",
        )

        await teacher.start_and_run(students, checks)

        chaos_duplicate = next(student for student in students if student.profile == "chaotic_duplicate")
        _, duplicate_answer = await chaos_duplicate.log.wait_for(
            lambda event: event.get("event") == "error" and event.get("code") == "duplicate_answer",
            timeout=5,
        )
        checks.add(
            "resposta repetida bloqueada",
            duplicate_answer.get("code") == "duplicate_answer",
            f"servidor rejeitou envio repetido de {chaos_duplicate.nickname}",
        )

        disconnecting_students = [student for student in students if student.profile == "chaotic_disconnect"]
        for disconnecting_student in disconnecting_students:
            assert disconnecting_student.player_id
            await teacher.log.wait_for(
                lambda event, player_id=disconnecting_student.player_id: event.get("event") == "player_left"
                and event.get("player_id") == player_id,
                timeout=8,
            )
        checks.add(
            "desconexão abrupta",
            True,
            f"{len(disconnecting_students)} aluno(s) desconectaram sem interromper a partida",
        )

        survivors = [student for student in students if student.profile != "chaotic_disconnect"]
        for student in survivors:
            await student.log.wait_for(lambda event: event.get("event") == "game_over", timeout=8)
        checks.add("sala continua para os demais", True, f"{len(survivors)} alunos receberam game_over")

        final_ranking = teacher.final_ranking
        scores = [int(entry["score"]) for entry in final_ranking]
        ordered = all(scores[index] >= scores[index + 1] for index in range(len(scores) - 1))
        checks.require(
            "ranking final ordenado",
            ordered,
            "pontuações em ordem não crescente" if ordered else f"ordem recebida: {scores}",
        )

        quick = next(student for student in students if student.profile == "quick")
        slow = next(student for student in students if student.profile == "slow")
        first_question_id = teacher.question_ids[0]
        quick_ack = quick.answer_acks.get(first_question_id)
        slow_ack = slow.answer_acks.get(first_question_id)
        faster_scored_more = bool(
            quick_ack
            and slow_ack
            and quick_ack.get("correct") is True
            and slow_ack.get("correct") is True
            and quick.sent_at.get(first_question_id, float("inf")) < slow.sent_at.get(first_question_id, 0)
            and int(quick_ack.get("points", 0)) > int(slow_ack.get("points", 0))
        )
        checks.require(
            "bônus favorece acerto rápido",
            faster_scored_more,
            f"{quick.nickname}: {quick_ack}; {slow.nickname}: {slow_ack}",
        )

        return final_ranking
    finally:
        await asyncio.gather(*(student.close() for student in students), return_exceptions=True)
        await teacher.close()


def print_report(
    checks: list[Check],
    ranking: list[dict[str, Any]],
    students: list[StudentAgent],
    requested_players: int,
) -> None:
    latencies = [latency for student in students for latency in student.latencies_ms]
    average_latency = statistics.fmean(latencies) if latencies else 0.0
    table = Table(title="Resumo do enxame", show_header=True, header_style="bold cyan")
    table.add_column("Verificação", style="white")
    table.add_column("Resultado", justify="center")
    table.add_column("Detalhe", overflow="fold")
    for check in checks:
        result = "[green]PASSOU[/green]" if check.passed else "[red]FALHOU[/red]"
        table.add_row(check.name, result, check.detail)
    console.print(table)

    profile_counts: dict[str, int] = {}
    for student in students:
        profile_counts[student.profile] = profile_counts.get(student.profile, 0) + 1
    profile_summary = ", ".join(f"{profile}: {count}" for profile, count in sorted(profile_counts.items()))
    console.print(Panel.fit(
        f"Alunos válidos simulados: {len(students)} (solicitados: {requested_players})\n"
        f"Sonda extra de nickname duplicado: 1\n"
        f"Latência média de resposta WebSocket (ida e volta): {average_latency:.6f} ms ({len(latencies)} confirmações)\n"
        f"Perfis: {profile_summary or 'nenhum'}",
        title="Carga e latência",
        border_style="blue",
    ))
    podium = Table(title="Top 3 do pódio")
    podium.add_column("Posição", justify="right")
    podium.add_column("Aluno")
    podium.add_column("Pontos", justify="right")
    for index, entry in enumerate(ranking[:3], start=1):
        podium.add_row(str(index), str(entry.get("nickname", "?")), str(entry.get("score", 0)))
    if not ranking:
        podium.add_row("—", "Sem ranking recebido", "—")
    console.print(podium)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Simula professor e alunos concorrentes no quiz.")
    parser.add_argument("--players", type=int, default=20, help="Quantidade de alunos válidos (mínimo 5; padrão: 20).")
    parser.add_argument("--url", default="http://localhost:8000", help="URL base da API (padrão: http://localhost:8000).")
    parser.add_argument("--question-seconds", type=int, default=8, help="Tempo da primeira questão; as próximas ganham 1s cada.")
    parser.add_argument("--seed", type=int, default=20261210, help="Semente para escolhas reproduzíveis.")
    args = parser.parse_args(argv)
    if args.players < len(BASE_PROFILES):
        parser.error(f"--players deve ser pelo menos {len(BASE_PROFILES)} para cobrir todos os perfis de borda.")
    if args.question_seconds < 3:
        parser.error("--question-seconds deve ser pelo menos 3.")
    return args


async def async_main(args: argparse.Namespace) -> int:
    checks = Checks()
    ranking: list[dict[str, Any]] = []
    students: list[StudentAgent] = []
    try:
        ranking = await run_swarm(args, checks, students)
    except Exception as error:
        checks.add("execução do enxame", False, str(error))
        console.print(f"[red]Falha no enxame:[/red] {error}")
    finally:
        print_report(checks.items, ranking, students, args.players)
    return 1 if any(not check.passed for check in checks.items) else 0


def main() -> int:
    args = parse_args()
    try:
        return asyncio.run(async_main(args))
    except KeyboardInterrupt:
        console.print("[yellow]Execução interrompida pelo usuário.[/yellow]")
        return 130


if __name__ == "__main__":
    sys.exit(main())
