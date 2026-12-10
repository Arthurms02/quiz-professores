"use client";

import {useState} from "react";
import {Check, Eye, Plus, Timer} from "lucide-react";
import type {QuestionInput} from "@/types/game";
import {QuestionContent} from "./QuestionContent";

type QuestionFormValue = Omit<QuestionInput, "indice_correto"> & {indice_correto: number | null};

const optionColors = [
  "bg-[#fff0f0] border-[#ef6a70]",
  "bg-[#ebf4ff] border-[#5b9df2]",
  "bg-[#fff7e4] border-[#edb640]",
  "bg-[#eaf9f2] border-[#63c79d]",
  "bg-[#f1ecff] border-[#a58bed]",
];

export function QuestionForm({
  onSubmit,
  initialValue,
  submitLabel = "Adicionar questão",
  onCancel,
  cancelLabel = "Cancelar",
  disabled = false,
}: {
  onSubmit: (question: QuestionInput) => Promise<boolean>;
  initialValue?: QuestionFormValue;
  submitLabel?: string;
  onCancel?: () => void;
  cancelLabel?: string;
  disabled?: boolean;
}) {
  const [enunciado, setEnunciado] = useState(initialValue?.enunciado ?? "");
  const [opcoes, setOpcoes] = useState<string[]>(initialValue?.opcoes?.slice() ?? ["", "", "", ""]);
  const [indiceCorreto, setIndiceCorreto] = useState<number | null>(initialValue?.indice_correto ?? null);
  const [tempoLimite, setTempoLimite] = useState(initialValue?.tempo_limite ?? 60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const updateOption = (index: number, value: string) => {
    setOpcoes((previous) => previous.map((option, position) => position === index ? value : option));
  };

  const changeOptionCount = (count: 4 | 5) => {
    setOpcoes((previous) => count === 5 ? [...previous, ""].slice(0, 5) : previous.slice(0, 4));
    if (count === 4 && indiceCorreto === 4) setIndiceCorreto(null);
    setError("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (indiceCorreto === null || indiceCorreto >= opcoes.length) {
      setError("Marque a alternativa correta antes de salvar.");
      return;
    }
    if (!enunciado.trim() || opcoes.some((option) => !option.trim())) {
      setError("Preencha o enunciado e todas as alternativas.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const success = await onSubmit({
        enunciado: enunciado.trim(),
        opcoes: opcoes.map((option) => option.trim()),
        indice_correto: indiceCorreto,
        tempo_limite: tempoLimite,
      });
      if (success && !initialValue) {
        setEnunciado("");
        setOpcoes(["", "", "", ""]);
        setIndiceCorreto(null);
      }
      if (!success) setError("Não foi possível salvar. Confira o aviso no painel e tente novamente.");
    } catch {
      setError("Não foi possível salvar a questão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-7">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)]">
        <div>
          <div className="mb-2 flex items-end justify-between gap-3"><label htmlFor="enunciado" className="label !mb-0">Enunciado da questão</label><span className="text-xs font-bold tabular-nums text-muted">{enunciado.length.toLocaleString("pt-BR")}/20.000</span></div>
          <textarea id="enunciado" value={enunciado} onChange={(event) => setEnunciado(event.target.value)} rows={13} maxLength={20000} required disabled={disabled || busy} className="field min-h-[290px] resize-y font-medium leading-relaxed" placeholder={"Cole um texto de apoio, depois escreva a pergunta.\n\nUse **negrito**, *itálico*, listas e tabelas em Markdown."} />
          <p className="mt-2 text-xs leading-relaxed text-muted">Use linhas em branco para separar parágrafos. Aceita **negrito**, *itálico*, listas, tabelas e imagens por URL em Markdown.</p>
        </div>
        <aside className="min-w-0 rounded-2xl border border-ink/10 bg-paper p-5" aria-label="Prévia do enunciado">
          <p className="mb-4 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-plum"><Eye size={16} /> Prévia para o aluno</p>
          <div className="max-h-[420px] overflow-y-auto text-base text-ink sm:text-lg">{enunciado.trim() ? <QuestionContent text={enunciado} /> : <p className="text-sm text-muted">Seu texto formatado aparece aqui enquanto você escreve.</p>}</div>
        </aside>
      </div>

      <fieldset>
        <legend className="sr-only">Alternativas; marque a resposta correta</legend>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><p className="label !mb-0">Alternativas <span className="font-medium text-muted">· escolha a correta</span></p><div className="flex rounded-xl bg-paper p-1" aria-label="Quantidade de alternativas">{([4, 5] as const).map((count) => <button key={count} type="button" onClick={() => changeOptionCount(count)} disabled={disabled || busy} aria-pressed={opcoes.length === count} className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${opcoes.length === count ? "bg-white text-plum shadow-sm" : "text-muted"}`}>{count} opções</button>)}</div></div>
        <div className="grid gap-3 lg:grid-cols-2">
          {opcoes.map((option, index) => (
            <div key={index} className={`rounded-2xl border-l-4 p-3 focus-within:ring-4 focus-within:ring-plum/20 ${optionColors[index]}`}>
              <div className="mb-2 flex items-center gap-3"><label className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white font-black text-ink" title={`Alternativa ${"ABCDE"[index]} correta`}><input type="radio" name="correct" checked={indiceCorreto === index} onChange={() => setIndiceCorreto(index)} className="absolute inset-0 cursor-pointer opacity-0" disabled={disabled || busy} aria-label={`Marcar alternativa ${"ABCDE"[index]} como correta`} />{indiceCorreto === index ? <Check size={20} className="text-[#278d64]" strokeWidth={3} /> : "ABCDE"[index]}</label><span className="text-xs font-bold text-muted">Alternativa {"ABCDE"[index]}</span>{indiceCorreto === index && <span className="ml-auto rounded-full bg-white px-2 py-1 text-[11px] font-black text-[#278d64]">CORRETA</span>}</div>
              <textarea value={option} onChange={(event) => updateOption(index, event.target.value)} maxLength={5000} rows={3} required disabled={disabled || busy} className="w-full resize-y rounded-xl bg-white/75 p-3 text-sm font-bold leading-relaxed text-ink outline-none placeholder:text-muted/50 focus:ring-2 focus:ring-plum/30" placeholder={`Texto da alternativa ${"ABCDE"[index]}`} aria-label={`Texto da alternativa ${"ABCDE"[index]}`} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end justify-between gap-5">
        <div><label htmlFor="time-limit" className="label flex items-center gap-2"><Timer size={17} /> Tempo por questão</label><div className="flex flex-wrap items-center gap-2">{[30, 60, 90, 120].map((seconds) => <button key={seconds} type="button" onClick={() => setTempoLimite(seconds)} disabled={disabled || busy} className={`rounded-xl border-2 px-3 py-2 text-sm font-black transition ${tempoLimite === seconds ? "border-plum bg-[#eee8ff] text-plum" : "border-ink/10 bg-white text-muted"}`}>{seconds}s</button>)}<input id="time-limit" type="number" min={1} max={3600} value={tempoLimite} onChange={(event) => setTempoLimite(Number(event.target.value))} required disabled={disabled || busy} className="field !w-24 !px-3 !py-2 text-sm font-bold" aria-label="Tempo personalizado em segundos" /><span className="text-xs font-bold text-muted">segundos</span></div></div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">{onCancel && <button type="button" onClick={onCancel} disabled={busy} className="tap-light flex-1 sm:flex-none">{cancelLabel}</button>}<button type="submit" disabled={disabled || busy} className="tap-primary flex-1 sm:flex-none"><Plus size={19} /> {busy ? "Salvando..." : submitLabel}</button></div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-[#fff0ee] px-4 py-3 text-sm font-bold text-[#ac4244]">{error}</p>}
    </form>
  );
}
