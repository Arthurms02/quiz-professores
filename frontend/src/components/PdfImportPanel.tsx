"use client";

import {useRef, useState} from "react";
import {AlertCircle, ArrowRight, FileText, Loader2, UploadCloud} from "lucide-react";
import {api} from "@/services/api";
import type {ImportedQuestionDraft, QuestionInput} from "@/types/game";
import {QuestionForm} from "./QuestionForm";

interface DraftItem {
  id: number;
  draft: ImportedQuestionDraft;
}

export function PdfImportPanel({
  roomCode,
  token,
  onSave,
}: {
  roomCode: string;
  token: string;
  onSave: (question: QuestionInput) => Promise<boolean>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importedCount, setImportedCount] = useState(0);
  const current = drafts[0];

  const upload = async (file?: File) => {
    if (!file || busy) return;
    setError("");
    if (!file.name.toLowerCase().endsWith(".pdf")) { setError("Selecione um arquivo PDF."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("O PDF pode ter até 10 MB."); return; }
    setBusy(true);
    try {
      const result = await api.importPdf(roomCode, file, token);
      setDrafts((previous) => [...previous, ...result.questions.map((draft) => ({id: ++nextId.current, draft}))]);
      setImportedCount((count) => count + result.questions.length);
      setWarnings(result.warnings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível ler o PDF.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const saveCurrent = async (question: QuestionInput) => {
    const saved = await onSave(question);
    if (saved) setDrafts((previous) => previous.slice(1));
    return saved;
  };

  return (
    <section className="surface mt-6 overflow-hidden p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow">Importação assistida</p><h2 className="mt-1 text-2xl font-black">Suas questões já estão no PDF?</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">Envie o arquivo e revise cada questão antes de adicionar à sala. Você pode corrigir texto, alternativas, gabarito e tempo.</p></div><span className="rounded-full bg-[#eee8ff] px-3 py-1.5 text-xs font-black text-plum">PDF · até 10 MB</span></div>
      <input ref={inputRef} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label="Selecionar PDF com questões" onChange={(event) => upload(event.target.files?.[0])} />
      <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); upload(event.dataTransfer.files[0]); }} className="mt-5 rounded-[22px] border-2 border-dashed border-plum/30 bg-[#f7f4ff] p-6 text-center transition hover:border-plum/60 sm:p-8"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#eee8ff] text-plum">{busy ? <Loader2 size={27} className="animate-spin" /> : <UploadCloud size={27} />}</span><p className="mt-3 font-black">{busy ? "Lendo e separando as questões..." : "Arraste o PDF aqui ou escolha o arquivo"}</p><p className="mt-1 text-xs text-muted">Funciona melhor com PDFs de texto selecionável e alternativas identificadas por A, B, C, D e E.</p><button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="tap-light mt-4"><FileText size={18} /> Escolher PDF</button></div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted"><AlertCircle size={15} className="mt-0.5 shrink-0" /> Textos em imagens, gráficos e páginas escaneadas não são extraídos automaticamente. Confira o enunciado na prévia antes de salvar.</p>
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff0ee] px-4 py-3 text-sm font-bold text-[#ad4745]">{error}</p>}
      {warnings.length > 0 && <div className="mt-4 rounded-xl bg-[#fff4de] px-4 py-3 text-sm text-[#8f691f]" role="status">{warnings.map((warning, index) => <p key={index}>{warning}</p>)}</div>}
      {importedCount > 0 && !current && <p role="status" className="mt-5 rounded-xl bg-[#e7f8ef] px-4 py-3 text-sm font-bold text-[#27805a]">Não há rascunhos pendentes. Você pode importar outro PDF quando quiser.</p>}
      {current && <div className="mt-7 border-t border-ink/10 pt-7"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Rascunho para revisão</p><h3 className="mt-1 text-xl font-black">Questão {current.draft.source_number} · página {current.draft.source_page}</h3></div><span className="rounded-full bg-paper px-3 py-1.5 text-xs font-black text-muted">{drafts.length} pendente{drafts.length === 1 ? "" : "s"}</span></div>{current.draft.warnings.length > 0 && <div className="mb-5 space-y-1 rounded-xl bg-[#fff4de] px-4 py-3 text-sm font-bold text-[#8f691f]">{current.draft.warnings.map((warning, index) => <p key={index}>{warning}</p>)}</div>}<QuestionForm key={current.id} initialValue={current.draft} onSubmit={saveCurrent} submitLabel="Salvar na sala" onCancel={() => setDrafts((previous) => previous.slice(1))} cancelLabel="Pular rascunho" /><div className="mt-4 flex items-center gap-2 text-xs font-bold text-muted"><ArrowRight size={15} /> Ao salvar ou pular, o próximo rascunho aparece aqui.</div></div>}
    </section>
  );
}
