export type RoomPhase = "lobby" | "question" | "results" | "finished";

export interface RoomSummary {
  code: string;
  phase: RoomPhase;
  question_count: number;
  player_count: number;
}

export interface QuestionInput {
  enunciado: string;
  opcoes: string[];
  indice_correto: number;
  tempo_limite: number;
}

export interface Question extends QuestionInput {
  id: string;
}

export interface ImportedQuestionDraft {
  source_page: number;
  source_number: string;
  enunciado: string;
  opcoes: string[];
  indice_correto: number | null;
  tempo_limite: number;
  warnings: string[];
}

export interface PdfImportResult {
  questions: ImportedQuestionDraft[];
  pages: number;
  warnings: string[];
}

export type PublicQuestion = Omit<Question, "indice_correto">;

export interface Player {
  id: string;
  nickname: string;
  score: number;
  connected: boolean;
}

export interface RankingEntry {
  nickname: string;
  score: number;
  posicao: number;
}

export interface RoomStateEvent {
  event: "room_state";
  room: RoomSummary;
  players: Player[];
  numero_atual: number;
}

export interface PlayerJoinedEvent {
  event: "player_joined";
  player_id: string;
  nickname: string;
  player_count?: number;
}

export interface PlayerLeftEvent {
  event: "player_left";
  player_id: string;
  nickname: string;
}

export interface QuestionStartedEvent {
  event: "question_started";
  question: PublicQuestion;
  numero: number;
  total: number;
  tempo_restante: number;
  already_answered: boolean;
}

export interface AnswerReceivedEvent {
  event: "answer_received";
  question_id: string;
  correct: boolean;
  points: number;
  score: number;
}

export interface QuestionResultsEvent {
  event: "question_results";
  question_id: string;
  indice_correto: number;
  contagem_opcoes: number[];
  total_respostas: number;
}

export interface LeaderboardEvent {
  event: "leaderboard";
  ranking: RankingEntry[];
}

export interface GameOverEvent {
  event: "game_over";
  ranking: RankingEntry[];
}

export interface GameErrorEvent {
  event: "error";
  code: string;
  detail: string;
}

export type ServerGameEvent =
  | RoomStateEvent
  | PlayerJoinedEvent
  | PlayerLeftEvent
  | QuestionStartedEvent
  | AnswerReceivedEvent
  | QuestionResultsEvent
  | LeaderboardEvent
  | GameOverEvent
  | GameErrorEvent;

export type ClientGameEvent =
  | {event: "start_game"}
  | {event: "next_question"}
  | {event: "end_game"}
  | {event: "submit_answer"; question_id: string; indice_opcao: number};

export interface RoundAnswer {
  questionId: string;
  selectedIndex: number | null;
  accepted: boolean;
  correct: boolean | null;
  points: number | null;
}
