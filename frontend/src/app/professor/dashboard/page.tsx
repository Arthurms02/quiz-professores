"use client";

import {useEffect, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {ArrowRight, BookOpenCheck, Check, Copy, Pencil, Plus, Sparkles, Trash2, Users} from "lucide-react";
import {TeacherShell} from "@/components/TeacherShell";
import {QuestionForm} from "@/components/QuestionForm";
import {PdfImportPanel} from "@/components/PdfImportPanel";
import {QuestionContent} from "@/components/QuestionContent";
import {api, ApiError} from "@/services/api";
import type {Question, QuestionInput, RoomSummary} from "@/types/game";

export default function DashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const editorRef = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const savedToken = sessionStorage.getItem("quiz:teacher:token");
    if (!savedToken) { router.replace("/professor/login"); return; }
    setToken(savedToken);
    const savedCode = sessionStorage.getItem("quiz:teacher:room");
    if (!savedCode) { setLoading(false); return; }
    Promise.all([api.getRoom(savedCode, savedToken), api.listQuestions(savedCode, savedToken)])
      .then(([savedRoom, savedQuestions]) => { setRoom(savedRoom); setQuestions(savedQuestions); })
      .catch((cause) => {
        if (cause instanceof ApiError && cause.status === 401) {
          sessionStorage.removeItem("quiz:teacher:token");
          router.replace("/professor/login");
        } else if (cause instanceof ApiError && cause.status === 404) {
          sessionStorage.removeItem("quiz:teacher:room");
        } else { setError(cause instanceof Error ? cause.message : "Falha ao carregar a sala."); }
      })
      .finally(() => setLoading(false));
  }, [router]);

  const createRoom = async () => {
    if (!token) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const created = await api.createRoom(token);
      setRoom(created);
      setQuestions([]);
      setEditingQuestion(null);
      sessionStorage.setItem("quiz:teacher:room", created.code);
      setMessage("Sala criada! Agora prepare suas perguntas.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        sessionStorage.removeItem("quiz:teacher:token");
        router.replace("/professor/login");
      } else setError(cause instanceof Error ? cause.message : "Não foi possível criar a sala.");
    }
    finally { setBusy(false); }
  };

  const addQuestion = async (input: QuestionInput) => {
    if (!token || !room) return false;
    setError(""); setMessage("");
    try {
      const created = await api.addQuestion(room.code, input, token);
      setQuestions((previous) => [...previous, created]);
      setRoom((previous) => previous ? {...previous, question_count: previous.question_count + 1} : previous);
      setMessage("Questão adicionada. Sua turma vai gostar dessa!");
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        sessionStorage.removeItem("quiz:teacher:token");
        router.replace("/professor/login");
      } else {
        if (cause instanceof ApiError && cause.status === 409) setRoom((previous) => previous ? {...previous, phase: "question"} : previous);
        setError(cause instanceof Error ? cause.message : "Não foi possível salvar a questão.");
      }
      return false;
    }
  };

  const deleteQuestion = async (id: string) => {
    if (!token || !room) return;
    setError(""); setMessage("");
    try {
      await api.deleteQuestion(room.code, id, token);
      setQuestions((previous) => previous.filter((question) => question.id !== id));
      if (editingQuestion?.id === id) setEditingQuestion(null);
      setRoom((previous) => previous ? {...previous, question_count: Math.max(0, previous.question_count - 1)} : previous);
      setMessage("Questão removida.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        sessionStorage.removeItem("quiz:teacher:token");
        router.replace("/professor/login");
      } else {
        if (cause instanceof ApiError && cause.status === 409) setRoom((previous) => previous ? {...previous, phase: "question"} : previous);
        setError(cause instanceof Error ? cause.message : "Não foi possível remover a questão.");
      }
    }
  };

  const updateQuestion = async (input: QuestionInput) => {
    if (!token || !room || !editingQuestion) return false;
    setError(""); setMessage("");
    try {
      const updated = await api.updateQuestion(room.code, editingQuestion.id, input, token);
      setQuestions((previous) => previous.map((question) => question.id === updated.id ? updated : question));
      setEditingQuestion(null);
      setMessage("Questão atualizada.");
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        sessionStorage.removeItem("quiz:teacher:token");
        router.replace("/professor/login");
      } else {
        if (cause instanceof ApiError && cause.status === 409) setRoom((previous) => previous ? {...previous, phase: "question"} : previous);
        setError(cause instanceof Error ? cause.message : "Não foi possível atualizar a questão.");
      }
      return false;
    }
  };

  const copyCode = async () => {
    if (!room) return;
    try { await navigator.clipboard.writeText(room.code); setMessage("Código copiado!"); }
    catch { setError("Não foi possível copiar automaticamente. Selecione o código acima."); }
  };

  return (
    <TeacherShell active="dashboard" roomCode={room?.code}>
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Painel do professor</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Prepare uma aula que fica na memória.</h1><p className="mt-2 text-muted">Monte as perguntas, compartilhe o código e comece a diversão.</p></div>{room ? <button onClick={createRoom} disabled={busy} className="tap-light"><Plus size={18} /> {busy ? "Criando..." : "Nova sala"}</button> : <span className="hidden rounded-full bg-[#e7f8ef] px-4 py-2 text-xs font-black text-[#26845d] sm:inline-flex sm:items-center sm:gap-2"><Sparkles size={15} /> PRONTO PARA APRENDER</span>}</div>
        {error && <p role="alert" className="mt-6 rounded-2xl bg-[#fff0ee] px-5 py-4 text-sm font-bold text-[#ac4244]">{error}</p>}
        {message && <p role="status" className="mt-6 rounded-2xl bg-[#e7f8ef] px-5 py-4 text-sm font-bold text-[#27805a]">{message}</p>}

        {loading ? <div className="surface mt-8 p-12 text-center font-bold text-muted">Carregando seu espaço...</div> : !room ? (
          <div className="surface relative mt-8 overflow-hidden p-8 sm:p-12"><div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#eee8ff]" /><div className="relative max-w-xl"><span className="grid h-16 w-16 place-items-center rounded-[22px] bg-[#eee8ff] text-plum"><Plus size={31} /></span><h2 className="mt-6 text-3xl font-black">Tudo começa com uma sala.</h2><p className="mt-3 text-muted">Crie um espaço para sua turma, adicione as perguntas e acompanhe cada descoberta ao vivo.</p><button onClick={createRoom} disabled={busy} className="tap-primary mt-7">{busy ? "Criando..." : "Criar nova sala"} <ArrowRight size={18} /></button></div></div>
        ) : (
          <>
            <div className="mt-8 grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
              <section className="relative overflow-hidden rounded-[28px] bg-[#2c2655] p-7 text-white sm:p-9"><div className="absolute -right-10 -top-12 h-48 w-48 rounded-full border-[30px] border-white/10" /><div className="relative"><p className="text-xs font-black uppercase tracking-[.2em] text-white/60">Código da sua sala</p><div className="mt-3 flex flex-wrap items-center gap-4"><strong className="text-[clamp(3.6rem,8vw,6.5rem)] font-black leading-none tracking-[.08em]">{room.code}</strong><button onClick={copyCode} className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 transition hover:bg-white/25" aria-label="Copiar código"><Copy size={20} /></button></div><p className="mt-4 max-w-md text-sm text-white/70">Mostre esse código para a turma. Cada aluno entra pelo celular com seu próprio apelido.</p></div></section>
              <section className="surface flex flex-col justify-between p-6 sm:p-8"><div className="flex items-center justify-between"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#e7f8ef] text-[#27805a]"><BookOpenCheck size={25} /></span><span className="rounded-full bg-paper px-3 py-1 text-xs font-black text-muted">{room.phase === "lobby" ? "EM PREPARAÇÃO" : "EM ANDAMENTO"}</span></div><div className="mt-5"><strong className="text-4xl font-black">{questions.length}</strong><p className="mt-1 text-sm font-bold text-muted">questões cadastradas</p></div><Link href={`/professor/sala/${room.code}`} className="tap-dark mt-5 w-full">Abrir sala ao vivo <ArrowRight size={18} /></Link></section>
            </div>
            {room.phase === "lobby" ? (
              <>
                <PdfImportPanel key={room.code} roomCode={room.code} token={token!} onSave={addQuestion} />
                <section ref={editorRef} className="surface mt-6 p-5 sm:p-8"><div className="mb-6 flex items-start gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#fff0dd] text-[#ac7518]">{editingQuestion ? <Pencil size={22} /> : <Plus size={22} />}</span><div><h2 className="text-xl font-black">{editingQuestion ? "Editar questão" : "Criar questão manualmente"}</h2><p className="text-sm text-muted">Textos longos ficam mais fáceis com parágrafos, listas e prévia formatada.</p></div></div><QuestionForm key={editingQuestion?.id ?? "new"} initialValue={editingQuestion ?? undefined} onSubmit={editingQuestion ? updateQuestion : addQuestion} submitLabel={editingQuestion ? "Salvar alterações" : "Adicionar questão"} onCancel={editingQuestion ? () => setEditingQuestion(null) : undefined} /></section>
              </>
            ) : <div className="surface mt-6 flex items-center gap-3 p-6 text-sm font-bold text-muted"><Check className="text-[#27805a]" size={22} /> Esta partida já começou. As perguntas ficam disponíveis para consulta.</div>}
            <section className="mt-7"><div className="mb-4 flex items-end justify-between"><div><p className="eyebrow">Sua sequência</p><h2 className="mt-1 text-2xl font-black">Questões da sala</h2></div><span className="text-sm font-bold text-muted">{questions.length} no total</span></div>{questions.length ? <div className="grid gap-3">{questions.map((question, index) => <article key={question.id} className="surface flex items-start gap-4 p-5 sm:p-6"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#eee8ff] text-sm font-black text-plum">{String(index + 1).padStart(2, "0")}</span><div className="min-w-0 flex-1"><div className="max-h-28 overflow-hidden font-bold leading-snug sm:text-lg"><QuestionContent text={question.enunciado.slice(0, 800)} /></div><p className="mt-2 text-sm text-muted">{question.tempo_limite}s · {question.opcoes.length} alternativas · Resposta: <span className="font-extrabold text-[#27805a]">{"ABCDE"[question.indice_correto]} · <QuestionContent text={question.opcoes[question.indice_correto]} compact /></span></p></div>{room.phase === "lobby" && <div className="flex shrink-0 flex-col gap-1"><button onClick={() => { setEditingQuestion(question); requestAnimationFrame(() => editorRef.current?.scrollIntoView({behavior: "smooth", block: "start"})); }} className="grid h-10 w-10 place-items-center rounded-xl text-muted transition hover:bg-[#eee8ff] hover:text-plum" aria-label={`Editar questão ${index + 1}`}><Pencil size={18} /></button><button onClick={() => deleteQuestion(question.id)} className="grid h-10 w-10 place-items-center rounded-xl text-muted transition hover:bg-[#fff0ee] hover:text-coral" aria-label={`Excluir questão ${index + 1}`}><Trash2 size={19} /></button></div>}</article>)}</div> : <div className="surface flex flex-col items-center px-6 py-12 text-center"><Users size={31} className="text-plum" /><h3 className="mt-3 font-black">Ainda não há perguntas.</h3><p className="mt-1 text-sm text-muted">Importe um PDF ou crie a primeira questão acima.</p></div>}</section>
          </>
        )}
      </div>
    </TeacherShell>
  );
}
