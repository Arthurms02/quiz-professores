import type {PdfImportResult, Question, QuestionInput, RoomSummary} from "@/types/game";

function apiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) return "/backend";
  if (typeof window !== "undefined") {
    try {
      const host = new URL(configured).hostname;
      const browserHost = window.location.hostname;
      if (["localhost", "127.0.0.1"].includes(host) && !["localhost", "127.0.0.1"].includes(browserHost)) {
        return "/backend";
      }
    } catch {
      // Relative URLs remain valid for a custom reverse proxy.
    }
  }
  return configured.replace(/\/$/, "");
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      ...options,
      cache: "no-store",
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? {"Content-Type": "application/json"} : {}),
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError("Não foi possível conectar ao servidor. Verifique se o backend está ligado.", 0);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string"
      ? body.detail
      : response.status >= 500
        ? "O servidor do jogo não está respondendo. Peça ao professor para verificar a conexão."
        : "Revise os dados e tente novamente.";
    throw new ApiError(detail, response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{token: string; token_type: string}>("/auth/login", {
      method: "POST",
      body: JSON.stringify({username, password}),
    }),
  createRoom: (token: string) => request<RoomSummary>("/rooms", {method: "POST"}, token),
  getRoom: (code: string, token: string) =>
    request<RoomSummary>(`/rooms/${encodeURIComponent(code)}`, {}, token),
  listQuestions: (code: string, token: string) =>
    request<Question[]>(`/rooms/${encodeURIComponent(code)}/questions`, {}, token),
  addQuestion: (code: string, input: QuestionInput, token: string) =>
    request<Question>(`/rooms/${encodeURIComponent(code)}/questions`, {
      method: "POST",
      body: JSON.stringify(input),
    }, token),
  updateQuestion: (code: string, id: string, input: QuestionInput, token: string) =>
    request<Question>(`/rooms/${encodeURIComponent(code)}/questions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }, token),
  importPdf: (code: string, file: File, token: string) => {
    const body = new FormData();
    body.append("file", file);
    return request<PdfImportResult>(`/rooms/${encodeURIComponent(code)}/questions/import-pdf`, {
      method: "POST",
      body,
    }, token);
  },
  deleteQuestion: (code: string, id: string, token: string) =>
    request<void>(`/rooms/${encodeURIComponent(code)}/questions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }, token),
};
