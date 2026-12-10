import asyncio
import json
from time import monotonic
from uuid import UUID, uuid4

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.manager import manager
from app.models import Player, SubmitAnswerMessage, incoming_message_adapter
from app.state import Answer, RoomState, state


router = APIRouter(tags=["websocket"])


def error_payload(code: str, detail: str) -> dict:
    return {"event": "error", "code": code, "detail": detail}


async def send_error(websocket: WebSocket, code: str, detail: str) -> None:
    await manager.send(websocket, error_payload(code, detail))


async def reject(websocket: WebSocket, code: str, detail: str) -> None:
    await websocket.send_json(error_payload(code, detail))
    await websocket.close(code=1008)


def question_payload(room: RoomState, player_id: UUID | None = None) -> dict:
    question = room.questions[room.current_index]
    return {
        "event": "question_started",
        "question": question.model_dump(mode="json", exclude={"indice_correto"}),
        "numero": room.current_index + 1,
        "total": len(room.questions),
        "tempo_restante": round(room.remaining_seconds(), 3),
        "already_answered": player_id in room.answers if player_id else False,
    }


def results_payload(room: RoomState) -> dict:
    question = room.questions[room.current_index]
    counts = [0] * len(question.opcoes)
    for answer in room.answers.values():
        counts[answer.indice_opcao] += 1
    return {
        "event": "question_results",
        "question_id": str(question.id),
        "indice_correto": question.indice_correto,
        "contagem_opcoes": counts,
        "total_respostas": len(room.answers),
    }


async def close_question(room: RoomState) -> None:
    if room.phase != "question":
        return
    room.phase = "results"
    task = room.timer_task
    room.timer_task = None
    if task is not None and task is not asyncio.current_task():
        task.cancel()
    await manager.broadcast(room.code, results_payload(room))
    await manager.broadcast(room.code, {"event": "leaderboard", "ranking": room.leaderboard()})


async def question_timer(room: RoomState, question_id: UUID, seconds: float) -> None:
    try:
        await asyncio.sleep(seconds)
        async with room.lock:
            if room.phase == "question" and room.questions[room.current_index].id == question_id:
                await close_question(room)
    except asyncio.CancelledError:
        return


async def start_question(room: RoomState) -> None:
    room.current_index += 1
    room.phase = "question"
    room.answers = {}
    question = room.questions[room.current_index]
    room.started_at = monotonic()
    room.deadline = room.started_at + question.tempo_limite
    room.timer_task = asyncio.create_task(question_timer(room, question.id, question.tempo_limite))
    await manager.broadcast(room.code, question_payload(room))


async def finish_game(room: RoomState) -> None:
    room.phase = "finished"
    task = room.timer_task
    room.timer_task = None
    if task is not None and task is not asyncio.current_task():
        task.cancel()
    await manager.broadcast(room.code, {"event": "game_over", "ranking": room.leaderboard()})


async def handle_teacher_event(room: RoomState, websocket: WebSocket, event: str) -> None:
    if event == "start_game":
        if room.phase != "lobby":
            await send_error(websocket, "room_started", "A partida já foi iniciada.")
        elif not room.questions:
            await send_error(websocket, "no_questions", "Cadastre pelo menos uma questão.")
        else:
            await start_question(room)
    elif event == "next_question":
        if room.phase == "lobby":
            await send_error(websocket, "game_not_started", "Inicie a partida primeiro.")
        elif room.phase == "finished":
            await send_error(websocket, "game_finished", "A partida já terminou.")
        else:
            if room.phase == "question":
                await close_question(room)
            if room.current_index + 1 < len(room.questions):
                await start_question(room)
            else:
                await finish_game(room)
    elif event == "end_game":
        if room.phase in ("lobby", "finished"):
            await send_error(websocket, "game_not_active", "Não há partida ativa para encerrar.")
        else:
            if room.phase == "question":
                await close_question(room)
            await finish_game(room)


async def handle_answer(room: RoomState, websocket: WebSocket, player_id: UUID, message: SubmitAnswerMessage) -> None:
    if room.phase != "question":
        await send_error(websocket, "question_closed", "Não há questão aberta.")
        return
    question = room.questions[room.current_index]
    if message.question_id != question.id:
        await send_error(websocket, "wrong_question", "A resposta não pertence à questão atual.")
        return
    if message.indice_opcao >= len(question.opcoes):
        await send_error(websocket, "invalid_option", "Essa alternativa não existe nesta questão.")
        return
    if player_id in room.answers:
        await send_error(websocket, "duplicate_answer", "Este jogador já respondeu à questão.")
        return
    now = monotonic()
    if room.deadline is None or now >= room.deadline:
        await close_question(room)
        await send_error(websocket, "time_expired", "O tempo da questão terminou.")
        return
    elapsed = now - room.started_at
    correct = message.indice_opcao == question.indice_correto
    remaining = max(0.0, room.deadline - now)
    points = 1000 + int(1000 * remaining / question.tempo_limite) if correct else 0
    room.answers[player_id] = Answer(message.indice_opcao, elapsed, points)
    room.players[player_id].score += points
    await manager.send(
        websocket,
        {
            "event": "answer_received",
            "question_id": str(question.id),
            "correct": correct,
            "points": points,
            "score": room.players[player_id].score,
        },
    )


async def send_room_snapshot(room: RoomState, websocket: WebSocket, player_id: UUID | None) -> None:
    await manager.send(
        websocket,
        {
            "event": "room_state",
            "room": room.summary().model_dump(mode="json"),
            "players": [player.model_dump(mode="json") for player in room.players.values()],
            "numero_atual": room.current_index + 1 if room.current_index >= 0 else 0,
        },
    )
    if room.phase == "question":
        await manager.send(websocket, question_payload(room, player_id))
    elif room.phase == "results":
        await manager.send(websocket, results_payload(room))
        await manager.send(websocket, {"event": "leaderboard", "ranking": room.leaderboard()})
    elif room.phase == "finished":
        await manager.send(websocket, {"event": "game_over", "ranking": room.leaderboard()})


@router.websocket("/ws/{room_code}/{client_type}/{identifier}")
async def game_socket(websocket: WebSocket, room_code: str, client_type: str, identifier: str) -> None:
    await websocket.accept()
    room = state.rooms.get(room_code.upper())
    if room is None:
        await reject(websocket, "room_not_found", "Sala não encontrada.")
        return
    if client_type not in ("teacher", "player"):
        await reject(websocket, "invalid_role", "Use teacher ou player.")
        return

    player_id: UUID | None = None
    connection_id = identifier
    async with room.lock:
        if client_type == "teacher":
            if not state.is_teacher_session(identifier):
                await reject(websocket, "unauthorized", "Token do professor inválido.")
                return
        else:
            nickname = identifier.strip()
            if not nickname or len(nickname) > 24:
                await reject(websocket, "invalid_nickname", "O nickname deve ter entre 1 e 24 caracteres.")
                return
            reconnect_id = websocket.query_params.get("player_id")
            if reconnect_id:
                try:
                    player_id = UUID(reconnect_id)
                except ValueError:
                    await reject(websocket, "invalid_player_id", "player_id inválido.")
                    return
                player = room.players.get(player_id)
                if player is None or player.nickname != nickname:
                    await reject(websocket, "invalid_player_id", "Jogador não encontrado nesta sala.")
                    return
                player.connected = True
            else:
                if room.phase != "lobby":
                    await reject(websocket, "room_started", "A sala já foi iniciada.")
                    return
                if any(player.nickname.casefold() == nickname.casefold() for player in room.players.values()):
                    await reject(websocket, "duplicate_nickname", "Nickname já usado nesta sala.")
                    return
                player_id = uuid4()
                room.players[player_id] = Player(id=player_id, nickname=nickname)
            connection_id = str(player_id)

        old_socket = manager.register(room.code, client_type, connection_id, websocket)
        if old_socket is not None:
            try:
                await old_socket.close(code=4001, reason="Conexão substituída.")
            except (OSError, RuntimeError):
                pass
        if player_id is not None:
            await manager.send(
                websocket,
                {"event": "player_joined", "player_id": str(player_id), "nickname": room.players[player_id].nickname},
            )
        await send_room_snapshot(room, websocket, player_id)
        if player_id is not None:
            await manager.broadcast(
                room.code,
                {
                    "event": "player_joined",
                    "player_id": str(player_id),
                    "nickname": room.players[player_id].nickname,
                    "player_count": len(room.players),
                },
                exclude=websocket,
            )

    try:
        while True:
            try:
                raw = await websocket.receive_text()
            except WebSocketDisconnect:
                break
            try:
                message = incoming_message_adapter.validate_python(json.loads(raw))
            except (json.JSONDecodeError, ValidationError, ValueError, TypeError):
                await send_error(websocket, "invalid_message", "Evento ou payload JSON inválido.")
                continue
            async with room.lock:
                if not manager.is_current(room.code, client_type, connection_id, websocket):
                    break
                if isinstance(message, SubmitAnswerMessage):
                    if player_id is None:
                        await send_error(websocket, "forbidden", "Somente alunos podem responder.")
                    else:
                        await handle_answer(room, websocket, player_id, message)
                elif player_id is not None:
                    await send_error(websocket, "forbidden", "Somente o professor pode controlar a partida.")
                else:
                    await handle_teacher_event(room, websocket, message.event)
    finally:
        async with room.lock:
            removed = manager.unregister(room.code, client_type, connection_id, websocket)
            if removed and player_id is not None:
                room.players[player_id].connected = False
                await manager.broadcast(
                    room.code,
                    {"event": "player_left", "player_id": str(player_id), "nickname": room.players[player_id].nickname},
                )
