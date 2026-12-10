from typing import Annotated, Literal, Union
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator


class QuestionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enunciado: str = Field(min_length=1, max_length=20000)
    opcoes: list[str] = Field(min_length=4, max_length=5)
    indice_correto: int = Field(ge=0, le=4)
    tempo_limite: int = Field(ge=1, le=3600)

    @field_validator("enunciado")
    @classmethod
    def validate_enunciado(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("O enunciado não pode estar vazio.")
        return value

    @field_validator("opcoes")
    @classmethod
    def validate_opcoes(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values]
        if any(not value for value in cleaned):
            raise ValueError("Todas as opções devem conter texto.")
        if any(len(value) > 5000 for value in cleaned):
            raise ValueError("Cada opção pode ter até 5.000 caracteres.")
        return cleaned

    @model_validator(mode="after")
    def validate_correct_index(self) -> "QuestionCreate":
        if self.indice_correto >= len(self.opcoes):
            raise ValueError("O índice correto deve apontar para uma opção existente.")
        return self


class Question(QuestionCreate):
    id: UUID


class ImportedQuestionDraft(BaseModel):
    source_page: int
    source_number: str
    enunciado: str
    opcoes: list[str]
    indice_correto: int | None
    tempo_limite: int = 90
    warnings: list[str] = Field(default_factory=list)


class PdfImportResult(BaseModel):
    questions: list[ImportedQuestionDraft]
    pages: int
    warnings: list[str] = Field(default_factory=list)


class Player(BaseModel):
    id: UUID
    nickname: str
    score: int = 0
    connected: bool = True


class Room(BaseModel):
    code: str
    phase: Literal["lobby", "question", "results", "finished"]
    question_count: int
    player_count: int


class StartGameMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event: Literal["start_game"]


class NextQuestionMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event: Literal["next_question"]


class EndGameMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event: Literal["end_game"]


class SubmitAnswerMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event: Literal["submit_answer"]
    question_id: UUID
    indice_opcao: int = Field(ge=0, le=4, strict=True)


IncomingMessage = Annotated[
    Union[StartGameMessage, NextQuestionMessage, EndGameMessage, SubmitAnswerMessage],
    Field(discriminator="event"),
]
incoming_message_adapter = TypeAdapter(IncomingMessage)
