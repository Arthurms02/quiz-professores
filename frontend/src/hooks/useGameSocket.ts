"use client";

import {useCallback, useEffect, useRef, useState} from "react";
import type {
  ClientGameEvent,
  Player,
  PublicQuestion,
  QuestionResultsEvent,
  RankingEntry,
  RoomPhase,
  RoundAnswer,
  ServerGameEvent,
} from "@/types/game";

type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "error";

export interface GameSocketState {
  connection: ConnectionStatus;
  connectionError: string | null;
  actionError: string | null;
  phase: RoomPhase;
  players: Player[];
  question: PublicQuestion | null;
  questionNumber: number;
  totalQuestions: number;
  deadlineAt: number | null;
  answer: RoundAnswer | null;
  results: QuestionResultsEvent | null;
  ranking: RankingEntry[];
  playerId: string | null;
}

const initialState: GameSocketState = {
  connection: "idle",
  connectionError: null,
  actionError: null,
  phase: "lobby",
  players: [],
  question: null,
  questionNumber: 0,
  totalQuestions: 0,
  deadlineAt: null,
  answer: null,
  results: null,
  ranking: [],
  playerId: null,
};

const terminalErrors: Record<string, string> = {
  room_not_found: "Essa sala não existe ou já foi encerrada.",
  duplicate_nickname: "Esse apelido já está em uso nesta sala. Escolha outro para entrar.",
  room_started: "A partida já começou. Peça ao professor para abrir uma nova sala.",
  invalid_player_id: "Não foi possível recuperar sua sessão. Entre novamente na sala.",
  unauthorized: "Sua sessão expirou. Faça login novamente.",
  invalid_role: "Tipo de conexão inválido.",
  invalid_nickname: "Escolha um apelido de até 24 caracteres.",
};

function playerStorageKey(roomCode: string, identifier: string) {
  return `quiz:player:${roomCode}:${identifier}`;
}

function answerStorageKey(roomCode: string, identifier: string, questionId: string) {
  return `quiz:answer:${roomCode}:${identifier}:${questionId}`;
}

export function useGameSocket({
  roomCode,
  role,
  identifier,
}: {
  roomCode: string;
  role: "player" | "teacher";
  identifier: string | null;
}) {
  const [state, setState] = useState<GameSocketState>(initialState);
  const [retryKey, setRetryKey] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!identifier || !roomCode) return;
    let active = true;
    let terminal = false;
    let attempts = 0;
    let startupTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const normalizedCode = roomCode.toUpperCase();
    const configuredWsUrl = process.env.NEXT_PUBLIC_WS_URL?.trim();
    const sameOriginWsUrl = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
    let wsBase = sameOriginWsUrl;
    if (configuredWsUrl) {
      try {
        const configuredHost = new URL(configuredWsUrl).hostname;
        const browserHost = window.location.hostname;
        if (!["localhost", "127.0.0.1"].includes(configuredHost) || ["localhost", "127.0.0.1"].includes(browserHost)) {
          wsBase = configuredWsUrl.replace(/\/$/, "");
        }
      } catch {
        wsBase = configuredWsUrl.replace(/\/$/, "");
      }
    }
    let everConnected = false;

    const connect = () => {
      if (!active) return;
      setState((previous) => ({
        ...previous,
        connection: attempts ? "reconnecting" : "connecting",
        connectionError: null,
      }));
      const savedId = role === "player"
        ? sessionStorage.getItem(playerStorageKey(normalizedCode, identifier))
        : null;
      const path = `/ws/${encodeURIComponent(normalizedCode)}/${role}/${encodeURIComponent(identifier)}`;
      const url = `${wsBase}${path}${savedId ? `?player_id=${encodeURIComponent(savedId)}` : ""}`;
      const socket = new WebSocket(url);
      socketRef.current = socket;

      socket.onopen = () => {
        if (!active) return;
        everConnected = true;
        attempts = 0;
        setState((previous) => ({...previous, connection: "connected", connectionError: null}));
      };

      socket.onmessage = (message) => {
        if (!active) return;
        let event: ServerGameEvent;
        try {
          event = JSON.parse(message.data) as ServerGameEvent;
        } catch {
          setState((previous) => ({...previous, actionError: "O servidor enviou uma mensagem inválida."}));
          return;
        }
        switch (event.event) {
          case "room_state":
            setState((previous) => ({
              ...previous,
              phase: event.room.phase,
              players: event.players,
              totalQuestions: event.room.question_count,
              questionNumber: event.numero_atual,
              actionError: null,
            }));
            break;
          case "player_joined":
            if (role === "player" && event.nickname === identifier) {
              sessionStorage.setItem(playerStorageKey(normalizedCode, identifier), event.player_id);
              setState((previous) => ({...previous, playerId: event.player_id}));
            }
            setState((previous) => {
              const found = previous.players.some((player) => player.id === event.player_id);
              return {
                ...previous,
                players: found
                  ? previous.players.map((player) => player.id === event.player_id ? {...player, connected: true} : player)
                  : [...previous.players, {id: event.player_id, nickname: event.nickname, score: 0, connected: true}],
              };
            });
            break;
          case "player_left":
            setState((previous) => ({
              ...previous,
              players: previous.players.map((player) =>
                player.id === event.player_id ? {...player, connected: false} : player
              ),
            }));
            break;
          case "question_started": {
            let savedAnswer: RoundAnswer | null = null;
            if (role === "player") {
              const stored = sessionStorage.getItem(answerStorageKey(normalizedCode, identifier, event.question.id));
              if (stored) {
                try { savedAnswer = JSON.parse(stored) as RoundAnswer; } catch { /* ignore corrupted local data */ }
              }
            }
            setState((previous) => ({
              ...previous,
              phase: "question",
              question: event.question,
              questionNumber: event.numero,
              totalQuestions: event.total,
              deadlineAt: Date.now() + event.tempo_restante * 1000,
              answer: event.already_answered
                ? savedAnswer || {questionId: event.question.id, selectedIndex: null, accepted: true, correct: null, points: null}
                : null,
              results: null,
              actionError: null,
            }));
            break;
          }
          case "answer_received":
            setState((previous) => {
              if (!previous.answer || previous.answer.questionId !== event.question_id) return previous;
              const answer = {...previous.answer, accepted: true, correct: event.correct, points: event.points};
              if (role === "player") {
                sessionStorage.setItem(answerStorageKey(normalizedCode, identifier, event.question_id), JSON.stringify(answer));
              }
              return {...previous, answer, actionError: null};
            });
            break;
          case "question_results":
            setState((previous) => ({...previous, phase: "results", results: event, deadlineAt: null}));
            break;
          case "leaderboard":
            setState((previous) => ({...previous, ranking: event.ranking}));
            break;
          case "game_over":
            setState((previous) => ({...previous, phase: "finished", ranking: event.ranking, deadlineAt: null}));
            break;
          case "error":
            if (terminalErrors[event.code]) {
              terminal = true;
              if (event.code === "invalid_player_id" && role === "player") {
                sessionStorage.removeItem(playerStorageKey(normalizedCode, identifier));
              }
              setState((previous) => ({
                ...previous,
                connection: "error",
                connectionError: terminalErrors[event.code],
              }));
              socket.close();
            } else {
              setState((previous) => ({
                ...previous,
                actionError: event.detail,
                answer: event.code === "duplicate_answer" && previous.answer
                  ? {...previous.answer, accepted: true}
                  : event.code === "wrong_question" || event.code === "question_closed" || event.code === "time_expired"
                    ? null
                    : previous.answer,
              }));
            }
            break;
        }
      };

      socket.onclose = () => {
        if (!active || socketRef.current !== socket || terminal) return;
        if (attempts >= 5) {
          setState((previous) => ({
            ...previous,
            connection: "error",
            connectionError: everConnected
              ? "A conexão caiu. Toque em Tentar novamente para voltar à partida."
              : "Não foi possível conectar ao servidor do jogo. Peça ao professor para verificar a conexão.",
          }));
          return;
        }
        const delay = Math.min(1000 * 2 ** attempts, 8000);
        attempts += 1;
        setState((previous) => ({...previous, connection: "reconnecting"}));
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    // In development Strict Mode immediately cleans up and re-runs effects.
    // Starting on the next task avoids creating a player twice in that cycle.
    startupTimer = setTimeout(connect, 0);
    return () => {
      active = false;
      if (startupTimer) clearTimeout(startupTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [roomCode, role, identifier, retryKey]);

  const send = useCallback((event: ClientGameEvent) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      setState((previous) => ({...previous, actionError: "Reconectando à sala. Tente novamente em um instante."}));
      return false;
    }
    socketRef.current.send(JSON.stringify(event));
    setState((previous) => ({...previous, actionError: null}));
    return true;
  }, []);

  const submitAnswer = useCallback((selectedIndex: number) => {
    if (role !== "player" || !state.question || state.answer) return false;
    const answer: RoundAnswer = {
      questionId: state.question.id,
      selectedIndex,
      accepted: false,
      correct: null,
      points: null,
    };
    if (!send({event: "submit_answer", question_id: state.question.id, indice_opcao: selectedIndex})) return false;
    setState((previous) => ({...previous, answer}));
    if (identifier) {
      sessionStorage.setItem(answerStorageKey(roomCode.toUpperCase(), identifier, state.question.id), JSON.stringify(answer));
    }
    return true;
  }, [identifier, role, roomCode, send, state.answer, state.question]);

  const retry = useCallback(() => setRetryKey((value) => value + 1), []);
  const clearActionError = useCallback(() => setState((previous) => ({...previous, actionError: null})), []);

  return {state, send, submitAnswer, retry, clearActionError};
}
