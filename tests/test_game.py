import unittest

from fastapi.testclient import TestClient

from app.main import app
from app.manager import manager
from app.state import state


class QuizTest(unittest.TestCase):
    def setUp(self) -> None:
        state.rooms.clear()
        state.teacher_sessions.clear()
        manager.connections.clear()
        manager.send_locks.clear()

    def login_and_room(self, client: TestClient) -> tuple[str, str, dict[str, str]]:
        response = client.post("/auth/login", json={"username": "admin", "password": "1234"})
        self.assertEqual(response.status_code, 200)
        token = response.json()["token"]
        headers = {"Authorization": f"Bearer {token}"}
        room = client.post("/rooms", headers=headers)
        self.assertEqual(room.status_code, 201)
        return token, room.json()["code"], headers

    def add_question(self, client: TestClient, code: str, headers: dict[str, str], seconds: int = 30) -> str:
        response = client.post(
            f"/rooms/{code}/questions",
            headers=headers,
            json={
                "enunciado": "Quanto é 2 + 2?",
                "opcoes": ["1", "2", "4", "5"],
                "indice_correto": 2,
                "tempo_limite": seconds,
            },
        )
        self.assertEqual(response.status_code, 201)
        return response.json()["id"]

    def test_rest_auth_and_questions(self) -> None:
        with TestClient(app) as client:
            self.assertEqual(client.post("/rooms").status_code, 401)
            self.assertEqual(
                client.post("/auth/login", json={"username": "admin", "password": "wrong"}).status_code,
                401,
            )
            _, code, headers = self.login_and_room(client)
            self.assertEqual(client.get(f"/rooms/{code.lower()}", headers=headers).json()["code"], code)
            self.assertEqual(client.get("/rooms/NOPE/questions", headers=headers).status_code, 404)
            self.assertEqual(
                client.post(
                    f"/rooms/{code}/questions",
                    headers=headers,
                    json={"enunciado": "Inválida", "opcoes": ["A"], "indice_correto": 0, "tempo_limite": 1},
                ).status_code,
                422,
            )
            question_id = self.add_question(client, code, headers)
            self.assertEqual(len(client.get(f"/rooms/{code}/questions", headers=headers).json()), 1)
            self.assertEqual(
                client.post(
                    f"/rooms/{code}/questions",
                    headers=headers,
                    json={"enunciado": "Índice inválido", "opcoes": ["A", "B", "C", "D"], "indice_correto": 4, "tempo_limite": 30},
                ).status_code,
                422,
            )
            updated = client.put(
                f"/rooms/{code}/questions/{question_id}",
                headers=headers,
                json={"enunciado": "Texto longo\n\n**Qual é a resposta?**", "opcoes": ["A", "B", "C", "D", "E"], "indice_correto": 4, "tempo_limite": 90},
            )
            self.assertEqual(updated.status_code, 200)
            self.assertEqual(updated.json()["id"], question_id)
            self.assertEqual(updated.json()["indice_correto"], 4)
            self.assertEqual(len(updated.json()["opcoes"]), 5)
            self.assertEqual(client.delete(f"/rooms/{code}/questions/{question_id}", headers=headers).status_code, 204)
            self.assertEqual(client.get(f"/rooms/{code}/questions", headers=headers).json(), [])

    def test_realtime_scoring_permissions_and_game_over(self) -> None:
        with TestClient(app) as client:
            token, code, headers = self.login_and_room(client)
            question_id = self.add_question(client, code, headers)
            with client.websocket_connect(f"/ws/{code}/teacher/{token}") as teacher:
                self.assertEqual(teacher.receive_json()["event"], "room_state")
                with client.websocket_connect(f"/ws/{code}/player/Ana") as ana:
                    ana_id = ana.receive_json()["player_id"]
                    self.assertEqual(ana.receive_json()["event"], "room_state")
                    self.assertEqual(teacher.receive_json()["event"], "player_joined")
                    with client.websocket_connect(f"/ws/{code}/player/Beto") as beto:
                        beto.receive_json()
                        beto.receive_json()
                        teacher.receive_json()
                        ana.receive_json()
                        with client.websocket_connect(f"/ws/{code}/player/ana") as duplicate:
                            self.assertEqual(duplicate.receive_json()["code"], "duplicate_nickname")
                        ana.send_json({"event": "start_game"})
                        self.assertEqual(ana.receive_json()["code"], "forbidden")
                        teacher.send_json({"event": "start_game"})
                        for socket in (teacher, ana, beto):
                            started = socket.receive_json()
                            self.assertEqual(started["event"], "question_started")
                            self.assertNotIn("indice_correto", started["question"])
                        self.assertEqual(
                            client.post(f"/rooms/{code}/questions", headers=headers, json={
                                "enunciado": "Nova", "opcoes": ["A", "B", "C", "D"],
                                "indice_correto": 0, "tempo_limite": 10,
                            }).status_code,
                            409,
                        )
                        ana.send_json({"event": "submit_answer", "question_id": question_id, "indice_opcao": 2})
                        answer = ana.receive_json()
                        self.assertGreaterEqual(answer["points"], 1000)
                        self.assertTrue(answer["correct"])
                        ana.send_json({"event": "submit_answer", "question_id": question_id, "indice_opcao": 2})
                        self.assertEqual(ana.receive_json()["code"], "duplicate_answer")
                        beto.send_json({"event": "submit_answer", "question_id": question_id, "indice_opcao": 4})
                        self.assertEqual(beto.receive_json()["code"], "invalid_option")
                        beto.send_json({"event": "submit_answer", "question_id": question_id, "indice_opcao": 0})
                        self.assertEqual(beto.receive_json()["points"], 0)
                        teacher.send_json({"event": "next_question"})
                        for socket in (teacher, ana, beto):
                            self.assertEqual(socket.receive_json()["event"], "question_results")
                            ranking = socket.receive_json()
                            self.assertEqual(ranking["event"], "leaderboard")
                            self.assertEqual(ranking["ranking"][0]["nickname"], "Ana")
                            self.assertEqual(ranking["ranking"][0]["posicao"], 1)
                            self.assertEqual(socket.receive_json()["event"], "game_over")
                        self.assertEqual(str(next(iter(state.rooms[code].players))), ana_id)

    def test_timeout_and_reconnection(self) -> None:
        with TestClient(app) as client:
            token, code, headers = self.login_and_room(client)
            self.add_question(client, code, headers, seconds=1)
            with client.websocket_connect(f"/ws/{code}/teacher/{token}") as teacher:
                teacher.receive_json()
                with client.websocket_connect(f"/ws/{code}/player/Ana") as ana:
                    player_id = ana.receive_json()["player_id"]
                    ana.receive_json()
                    teacher.receive_json()
                self.assertEqual(teacher.receive_json()["event"], "player_left")
                teacher.send_json({"event": "start_game"})
                teacher.receive_json()
                with client.websocket_connect(f"/ws/{code}/player/Ana") as no_id:
                    self.assertEqual(no_id.receive_json()["code"], "room_started")
                with client.websocket_connect(f"/ws/{code}/player/Ana?player_id={player_id}") as ana_again:
                    self.assertEqual(ana_again.receive_json()["player_id"], player_id)
                    self.assertEqual(ana_again.receive_json()["event"], "room_state")
                    self.assertEqual(ana_again.receive_json()["event"], "question_started")
                    self.assertEqual(teacher.receive_json()["event"], "player_joined")
                    self.assertEqual(teacher.receive_json()["event"], "question_results")
                    self.assertEqual(teacher.receive_json()["event"], "leaderboard")
                    self.assertEqual(ana_again.receive_json()["event"], "question_results")
                    self.assertEqual(ana_again.receive_json()["event"], "leaderboard")
                    teacher.send_json({"event": "next_question"})
                    self.assertEqual(teacher.receive_json()["event"], "game_over")

    def test_replacing_player_socket_keeps_new_connection_active(self) -> None:
        with TestClient(app) as client:
            token, code, _ = self.login_and_room(client)
            with client.websocket_connect(f"/ws/{code}/teacher/{token}") as teacher:
                teacher.receive_json()
                with client.websocket_connect(f"/ws/{code}/player/Ana") as old_socket:
                    player_id = old_socket.receive_json()["player_id"]
                    old_socket.receive_json()
                    teacher.receive_json()
                    with client.websocket_connect(f"/ws/{code}/player/Ana?player_id={player_id}") as new_socket:
                        self.assertEqual(new_socket.receive_json()["player_id"], player_id)
                        self.assertEqual(new_socket.receive_json()["event"], "room_state")
                        self.assertEqual(teacher.receive_json()["event"], "player_joined")
                        self.assertTrue(state.rooms[code].players[next(iter(state.rooms[code].players))].connected)
                    self.assertEqual(teacher.receive_json()["event"], "player_left")

    def test_next_question_starts_second_round(self) -> None:
        with TestClient(app) as client:
            token, code, headers = self.login_and_room(client)
            first_id = self.add_question(client, code, headers)
            second_id = self.add_question(client, code, headers)
            with client.websocket_connect(f"/ws/{code}/teacher/{token}") as teacher:
                teacher.receive_json()
                with client.websocket_connect(f"/ws/{code}/player/Ana") as ana:
                    ana.receive_json()
                    ana.receive_json()
                    teacher.receive_json()
                    teacher.send_json({"event": "start_game"})
                    self.assertEqual(teacher.receive_json()["question"]["id"], first_id)
                    self.assertEqual(ana.receive_json()["question"]["id"], first_id)
                    teacher.send_json({"event": "next_question"})
                    for socket in (teacher, ana):
                        self.assertEqual(socket.receive_json()["event"], "question_results")
                        self.assertEqual(socket.receive_json()["event"], "leaderboard")
                        self.assertEqual(socket.receive_json()["question"]["id"], second_id)
                    ana.send_json({"event": "submit_answer", "question_id": first_id, "indice_opcao": 2})
                    self.assertEqual(ana.receive_json()["code"], "wrong_question")
                    teacher.send_json({"event": "next_question"})
                    for socket in (teacher, ana):
                        self.assertEqual(socket.receive_json()["event"], "question_results")
                        self.assertEqual(socket.receive_json()["event"], "leaderboard")
                        self.assertEqual(socket.receive_json()["event"], "game_over")

    def test_five_option_game(self) -> None:
        with TestClient(app) as client:
            token, code, headers = self.login_and_room(client)
            response = client.post(
                f"/rooms/{code}/questions",
                headers=headers,
                json={"enunciado": "Texto de apoio\n\n**Pergunta:** escolha E.", "opcoes": ["A", "B", "C", "D", "E"], "indice_correto": 4, "tempo_limite": 30},
            )
            self.assertEqual(response.status_code, 201)
            question_id = response.json()["id"]
            with client.websocket_connect(f"/ws/{code}/teacher/{token}") as teacher:
                teacher.receive_json()
                with client.websocket_connect(f"/ws/{code}/player/Ana") as ana:
                    ana.receive_json()
                    ana.receive_json()
                    teacher.receive_json()
                    teacher.send_json({"event": "start_game"})
                    for socket in (teacher, ana):
                        started = socket.receive_json()
                        self.assertEqual(len(started["question"]["opcoes"]), 5)
                        self.assertIn("**Pergunta:**", started["question"]["enunciado"])
                    ana.send_json({"event": "submit_answer", "question_id": question_id, "indice_opcao": 4})
                    self.assertTrue(ana.receive_json()["correct"])
                    teacher.send_json({"event": "next_question"})
                    for socket in (teacher, ana):
                        results = socket.receive_json()
                        self.assertEqual(results["indice_correto"], 4)
                        self.assertEqual(results["contagem_opcoes"], [0, 0, 0, 0, 1])
                        socket.receive_json()
                        socket.receive_json()


if __name__ == "__main__":
    unittest.main()
