from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.models import PdfImportResult, Question, QuestionCreate, Room
from app.pdf_import import parse_pdf
from app.routes.auth import require_teacher
from app.state import RoomState, state


router = APIRouter(prefix="/rooms", tags=["rooms"], dependencies=[Depends(require_teacher)])


def get_room_or_404(room_code: str) -> RoomState:
    room = state.rooms.get(room_code.upper())
    if room is None:
        raise HTTPException(status_code=404, detail="Sala não encontrada.")
    return room


def require_lobby(room: RoomState) -> None:
    if room.phase != "lobby":
        raise HTTPException(status_code=409, detail="A sala já foi iniciada.")


@router.post("", response_model=Room, status_code=status.HTTP_201_CREATED)
async def create_room() -> Room:
    return (await state.create_room()).summary()


@router.get("/{room_code}", response_model=Room)
async def get_room(room_code: str) -> Room:
    room = get_room_or_404(room_code)
    async with room.lock:
        return room.summary()


@router.post("/{room_code}/questions", response_model=Question, status_code=status.HTTP_201_CREATED)
async def add_question(room_code: str, payload: QuestionCreate) -> Question:
    room = get_room_or_404(room_code)
    async with room.lock:
        require_lobby(room)
        question = Question(id=uuid4(), **payload.model_dump())
        room.questions.append(question)
        return question


@router.get("/{room_code}/questions", response_model=list[Question])
async def list_questions(room_code: str) -> list[Question]:
    room = get_room_or_404(room_code)
    async with room.lock:
        return list(room.questions)


@router.post("/{room_code}/questions/import-pdf", response_model=PdfImportResult)
async def import_pdf_questions(room_code: str, file: UploadFile = File(...)) -> PdfImportResult:
    room = get_room_or_404(room_code)
    async with room.lock:
        require_lobby(room)
    content = await file.read(10 * 1024 * 1024 + 1)
    await file.close()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="O PDF pode ter até 10 MB.")
    if not content.lstrip().startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="Envie um arquivo PDF válido.")
    try:
        result = await run_in_threadpool(parse_pdf, content)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    if not result.questions:
        raise HTTPException(status_code=422, detail="Nenhuma questão com alternativas A a D foi encontrada. Confira a formatação do PDF.")
    async with room.lock:
        require_lobby(room)
    return result


@router.put("/{room_code}/questions/{question_id}", response_model=Question)
async def update_question(room_code: str, question_id: UUID, payload: QuestionCreate) -> Question:
    room = get_room_or_404(room_code)
    async with room.lock:
        require_lobby(room)
        for index, question in enumerate(room.questions):
            if question.id == question_id:
                updated = Question(id=question_id, **payload.model_dump())
                room.questions[index] = updated
                return updated
        raise HTTPException(status_code=404, detail="Questão não encontrada.")


@router.delete("/{room_code}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(room_code: str, question_id: UUID) -> None:
    room = get_room_or_404(room_code)
    async with room.lock:
        require_lobby(room)
        for index, question in enumerate(room.questions):
            if question.id == question_id:
                room.questions.pop(index)
                return
        raise HTTPException(status_code=404, detail="Questão não encontrada.")
