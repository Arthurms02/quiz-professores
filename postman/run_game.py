"""Executa os fluxos WebSocket que o Collection Runner do Postman não suporta."""

import argparse
import json
import os
from contextlib import ExitStack
from time import monotonic
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

from websockets.sync.client import connect


class QuizRunner:
    def __init__(self, base_url: str, username: str, password: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.ws_base = self.base_url.replace("http://", "ws://", 1).replace("https://", "wss://", 1)
        self.username = username
        self.password = password

    def api(self, method: str, path: str, payload: dict | None = None, token: str | None = None):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        request = Request(self.base_url + path, data=data, headers=headers, method=method)
        try:
            with urlopen(request, timeout=5) as response:
                body = response.read()
                return response.status, json.loads(body) if body else None
        except HTTPError as error:
            body = error.read().decode("utf-8", errors="replace")
            raise AssertionError(f"{method} {path}: HTTP {error.code}: {body}") from error

    def setup(self, seconds: list[int]) -> tuple[str, str, list[str]]:
        status, session = self.api(
            "POST", "/auth/login", {"username": self.username, "password": self.password}
        )
        assert status == 200
        token = session["token"]
        status, room = self.api("POST", "/rooms", token=token)
        assert status == 201
        code = room["code"]
        question_ids = []
        for index, time_limit in enumerate(seconds, start=1):
            status, question = self.api(
                "POST",
                f"/rooms/{code}/questions",
                {
                    "enunciado": f"Questão {index}: qual é a alternativa correta?",
                    "opcoes": ["A", "B", "C", "D"],
                    "indice_correto": 2,
                    "tempo_limite": time_limit,
                },
                token,
            )
            assert status == 201
            question_ids.append(question["id"])
        return token, code, question_ids

    def socket_url(self, code: str, role: str, identifier: str, player_id: str | None = None) -> str:
        path = f"/ws/{code}/{role}/{quote(identifier, safe='')}"
        return self.ws_base + path + (f"?player_id={quote(player_id)}" if player_id else "")

    @staticmethod
    def event(socket, expected: str, timeout: float = 6.0) -> dict:
        deadline = monotonic() + timeout
        while True:
            remaining = deadline - monotonic()
            if remaining <= 0:
                raise AssertionError(f"Tempo esgotado aguardando '{expected}'.")
            message = json.loads(socket.recv(timeout=remaining))
            if message.get("event") == "error" and expected != "error":
                raise AssertionError(f"Erro WebSocket inesperado: {message}")
            if message.get("event") == expected:
                return message

    @classmethod
    def error(cls, socket, code: str) -> None:
        message = cls.event(socket, "error")
        assert message["code"] == code, message

    def full_game(self) -> None:
        token, code, question_ids = self.setup([30, 30])
        with ExitStack() as stack:
            teacher = stack.enter_context(connect(self.socket_url(code, "teacher", token)))
            self.event(teacher, "room_state")
            ana = stack.enter_context(connect(self.socket_url(code, "player", "Ana")))
            self.event(ana, "player_joined")
            self.event(ana, "room_state")
            self.event(teacher, "player_joined")
            beto = stack.enter_context(connect(self.socket_url(code, "player", "Beto")))
            self.event(beto, "player_joined")
            self.event(beto, "room_state")
            self.event(teacher, "player_joined")
            self.event(ana, "player_joined")

            duplicate = stack.enter_context(connect(self.socket_url(code, "player", "ana")))
            self.error(duplicate, "duplicate_nickname")

            teacher.send(json.dumps({"event": "start_game"}))
            for socket in (teacher, ana, beto):
                started = self.event(socket, "question_started")
                assert started["question"]["id"] == question_ids[0]
                assert "indice_correto" not in started["question"]

            ana.send(json.dumps({"event": "submit_answer", "question_id": question_ids[0], "indice_opcao": 2}))
            first_answer = self.event(ana, "answer_received")
            assert first_answer["correct"] and first_answer["points"] >= 1000
            ana.send(json.dumps({"event": "submit_answer", "question_id": question_ids[0], "indice_opcao": 2}))
            self.error(ana, "duplicate_answer")
            beto.send(json.dumps({"event": "submit_answer", "question_id": question_ids[0], "indice_opcao": 0}))
            assert self.event(beto, "answer_received")["points"] == 0

            teacher.send(json.dumps({"event": "next_question"}))
            for socket in (teacher, ana, beto):
                assert self.event(socket, "question_results")["indice_correto"] == 2
                assert self.event(socket, "leaderboard")["ranking"][0]["nickname"] == "Ana"
                assert self.event(socket, "question_started")["question"]["id"] == question_ids[1]

            ana.send(json.dumps({"event": "submit_answer", "question_id": question_ids[1], "indice_opcao": 2}))
            second_answer = self.event(ana, "answer_received")
            assert second_answer["score"] > first_answer["score"]
            beto.send(json.dumps({"event": "submit_answer", "question_id": question_ids[1], "indice_opcao": 0}))
            assert self.event(beto, "answer_received")["points"] == 0

            teacher.send(json.dumps({"event": "next_question"}))
            for socket in (teacher, ana, beto):
                self.event(socket, "question_results")
                ranking = self.event(socket, "leaderboard")["ranking"]
                assert ranking[0]["nickname"] == "Ana" and ranking[0]["posicao"] == 1
                assert self.event(socket, "game_over")["ranking"] == ranking
        print(f"OK: partida completa, duas questões e ranking (sala {code}).")

    def timeout(self) -> None:
        token, code, question_ids = self.setup([1])
        with ExitStack() as stack:
            teacher = stack.enter_context(connect(self.socket_url(code, "teacher", token)))
            self.event(teacher, "room_state")
            ana = stack.enter_context(connect(self.socket_url(code, "player", "Ana")))
            self.event(ana, "player_joined")
            self.event(ana, "room_state")
            self.event(teacher, "player_joined")
            teacher.send(json.dumps({"event": "start_game"}))
            assert self.event(teacher, "question_started")["question"]["id"] == question_ids[0]
            self.event(ana, "question_started")
            for socket in (teacher, ana):
                self.event(socket, "question_results")
                self.event(socket, "leaderboard")
            ana.send(json.dumps({"event": "submit_answer", "question_id": question_ids[0], "indice_opcao": 2}))
            self.error(ana, "question_closed")
            teacher.send(json.dumps({"event": "next_question"}))
            for socket in (teacher, ana):
                self.event(socket, "game_over")
        print(f"OK: tempo limite e resposta tardia (sala {code}).")

    def reconnect(self) -> None:
        token, code, question_ids = self.setup([10])
        with ExitStack() as stack:
            teacher = stack.enter_context(connect(self.socket_url(code, "teacher", token)))
            self.event(teacher, "room_state")
            with connect(self.socket_url(code, "player", "Ana")) as ana:
                player_id = self.event(ana, "player_joined")["player_id"]
                self.event(ana, "room_state")
                self.event(teacher, "player_joined")
            self.event(teacher, "player_left")
            teacher.send(json.dumps({"event": "start_game"}))
            self.event(teacher, "question_started")
            ana_again = stack.enter_context(connect(self.socket_url(code, "player", "Ana", player_id)))
            assert self.event(ana_again, "player_joined")["player_id"] == player_id
            self.event(ana_again, "room_state")
            assert self.event(ana_again, "question_started")["question"]["id"] == question_ids[0]
            self.event(teacher, "player_joined")
            ana_again.send(json.dumps({"event": "submit_answer", "question_id": question_ids[0], "indice_opcao": 2}))
            assert self.event(ana_again, "answer_received")["correct"]
            teacher.send(json.dumps({"event": "next_question"}))
            for socket in (teacher, ana_again):
                self.event(socket, "question_results")
                self.event(socket, "leaderboard")
                self.event(socket, "game_over")
        print(f"OK: reconexão durante a questão (sala {code}).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Runner dos fluxos WebSocket do quiz.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--username", default=os.getenv("ADMIN_USERNAME", "admin"))
    parser.add_argument("--password", default=os.getenv("ADMIN_PASSWORD", "1234"))
    parser.add_argument("--flow", choices=("all", "full", "timeout", "reconnect"), default="all")
    args = parser.parse_args()
    runner = QuizRunner(args.base_url, args.username, args.password)
    flows = ("full", "timeout", "reconnect") if args.flow == "all" else (args.flow,)
    for flow in flows:
        {"full": runner.full_game, "timeout": runner.timeout, "reconnect": runner.reconnect}[flow]()


if __name__ == "__main__":
    main()
