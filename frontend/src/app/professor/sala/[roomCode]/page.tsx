"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {useParams, useRouter} from "next/navigation";
import {ArrowRight, Check, Copy, Crown, ExternalLink, MonitorPlay, Play, RotateCcw, SkipForward, Sparkles, Users, WifiOff} from "lucide-react";
import {TeacherShell} from "@/components/TeacherShell";
import {TimerBar} from "@/components/TimerBar";
import {Leaderboard} from "@/components/Leaderboard";
import {Podium} from "@/components/Podium";
import {QuestionContent} from "@/components/QuestionContent";
import {useGameSocket} from "@/hooks/useGameSocket";

export default function LiveRoomPage() {
  const params = useParams<{roomCode: string}>();
  const roomCode = params.roomCode.toUpperCase();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const saved = sessionStorage.getItem("quiz:teacher:token");
    if (!saved) { router.replace("/professor/login"); return; }
    setToken(saved);
    sessionStorage.setItem("quiz:teacher:room", roomCode);
  }, [roomCode, router]);
  const {state, send, retry, clearActionError} = useGameSocket({roomCode, role: "teacher", identifier: token});
  const connectedPlayers = state.players.filter((player) => player.connected);

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(roomCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { /* code remains visible for manual copying */ }
  };

  return (
    <TeacherShell active="live" roomCode={roomCode}>
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow flex items-center gap-2"><MonitorPlay size={17} /> Sala ao vivo</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">A aula está acontecendo!</h1><p className="mt-2 text-muted">Acompanhe sua turma e conduza cada rodada.</p></div><Link href="/professor/dashboard" className="text-sm font-bold text-plum hover:underline">Voltar para as questões <ArrowRight size={16} className="inline" /></Link></div>
        {state.connection !== "connected" && token && <div className={`mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-sm font-bold ${state.connection === "error" ? "bg-[#fff0ee] text-[#ad4745]" : "bg-[#fff3dc] text-[#926516]"}`} role="alert"><span className="flex items-center gap-2"><WifiOff size={19} /> {state.connection === "error" ? state.connectionError : state.connection === "reconnecting" ? "Reconectando ao jogo..." : "Conectando à sala..."}</span>{state.connection === "error" && <div className="flex gap-4"><button onClick={retry} className="flex items-center gap-2 underline"><RotateCcw size={16} /> Tentar novamente</button><Link href="/professor/login" className="underline">Fazer login</Link></div>}</div>}
        {state.actionError && <div className="mt-6 flex items-center justify-between rounded-2xl bg-[#fff0ee] px-5 py-4 text-sm font-bold text-[#ad4745]" role="alert"><span>{state.actionError}</span><button onClick={clearActionError} aria-label="Fechar aviso">×</button></div>}

        <div className="mt-7 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,.85fr)]">
          <div className="space-y-6">
            <section className="relative overflow-hidden rounded-[30px] bg-[#2c2655] px-7 py-8 text-white sm:px-10 sm:py-10"><div className="absolute -right-10 -top-12 h-48 w-48 rounded-full border-[32px] border-white/10" /><div className="relative flex flex-wrap items-center justify-between gap-5"><div><p className="text-xs font-black uppercase tracking-[.2em] text-white/60">Código para a turma</p><div className="mt-2 flex items-center gap-3"><strong className="text-[clamp(3.6rem,8vw,6rem)] font-black leading-none tracking-[.07em]">{roomCode}</strong><button onClick={copyCode} aria-label="Copiar código da sala" className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 hover:bg-white/25">{copied ? <Check size={21} /> : <Copy size={21} />}</button></div><p className="mt-4 text-sm text-white/65">Peça aos alunos para entrar no Quiz da Prof.ª Sinthia dias pelo celular.</p></div><div className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-plum/80 text-gold"><Sparkles size={39} /></div></div></section>

            <section className="surface p-6 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Controle da partida</p><h2 className="mt-1 text-2xl font-black">{state.phase === "lobby" ? "Pronto para começar?" : state.phase === "question" ? `Questão ${state.questionNumber} no ar` : state.phase === "results" ? "Rodada encerrada" : "Partida finalizada"}</h2></div><span className={`rounded-full px-3 py-1.5 text-xs font-black uppercase tracking-wider ${state.phase === "question" ? "bg-[#e7f8ef] text-[#27805a]" : state.phase === "lobby" ? "bg-[#eee8ff] text-plum" : "bg-[#fff2d9] text-[#a9781e]"}`}>{state.phase === "question" ? "Ao vivo" : state.phase === "lobby" ? "Sala de espera" : state.phase === "results" ? "Resultados" : "Finalizado"}</span></div>
              <p className="mt-3 text-sm leading-relaxed text-muted">{state.phase === "lobby" ? "Confira os participantes e inicie quando as questões estiverem prontas." : state.phase === "question" ? "A turma está respondendo. Você pode aguardar o tempo ou avançar a qualquer momento." : state.phase === "results" ? "Os resultados já foram enviados. Avance quando a turma estiver pronta." : "Obrigado por jogar com a turma!"}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                {state.phase === "lobby" && <button onClick={() => send({event: "start_game"})} disabled={state.connection !== "connected" || state.totalQuestions === 0} className="tap-primary"><Play size={18} fill="currentColor" /> Iniciar jogo</button>}
                {(state.phase === "question" || state.phase === "results") && <button onClick={() => send({event: "next_question"})} disabled={state.connection !== "connected"} className="tap-primary"><SkipForward size={19} /> {state.questionNumber >= state.totalQuestions ? "Ver resultado final" : state.phase === "question" ? "Encerrar e avançar" : "Próxima questão"}</button>}
                {(state.phase === "question" || state.phase === "results") && <button onClick={() => { if (window.confirm("Encerrar a partida agora e mostrar o pódio?")) send({event: "end_game"}); }} disabled={state.connection !== "connected"} className="tap-light">Encerrar partida</button>}
              </div>
              {state.totalQuestions === 0 && state.phase === "lobby" && <p className="mt-4 text-sm font-bold text-coral">Adicione pelo menos uma questão no painel para iniciar.</p>}
            </section>

            {state.phase === "question" && state.question && <section className="surface enter-up p-6 sm:p-8"><div className="mb-6 flex items-center justify-between"><span className="eyebrow">Questão {state.questionNumber} de {state.totalQuestions}</span><span className="text-xs font-bold text-muted">Na tela dos alunos</span></div><TimerBar deadlineAt={state.deadlineAt} totalSeconds={state.question.tempo_limite} /><div className="mt-7 text-xl font-bold leading-relaxed sm:text-2xl"><QuestionContent text={state.question.enunciado} /></div><div className="mt-6 grid gap-3 sm:grid-cols-2">{state.question.opcoes.map((option, index) => <div key={index} className={`rounded-2xl px-4 py-3 font-bold ${["bg-[#fff0f0]", "bg-[#ebf4ff]", "bg-[#fff7e4]", "bg-[#eaf9f2]", "bg-[#f1ecff]"][index]}`}><span className="mr-2 font-black">{"ABCDE"[index]}</span> <QuestionContent text={option} compact /></div>)}</div></section>}

            {state.phase === "results" && state.results && <section className="surface enter-up p-6 sm:p-8"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#e7f8ef] text-[#27805a]"><Check size={23} /></span><div><p className="eyebrow">Resposta correta</p><div className="text-xl font-black"><QuestionContent text={state.question?.opcoes[state.results.indice_correto] ?? ""} compact /></div></div></div><p className="mt-5 text-sm font-bold text-muted">{state.results.total_respostas} resposta{state.results.total_respostas === 1 ? "" : "s"} nesta rodada</p><div className={`mt-4 grid gap-2 ${state.results.contagem_opcoes.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>{state.results.contagem_opcoes.map((count, index) => <div key={index} className={`rounded-xl p-3 text-center ${index === state.results?.indice_correto ? "bg-[#e7f8ef] text-[#27805a]" : "bg-paper text-muted"}`}><span className="block text-xs font-black">{"ABCDE"[index]}</span><strong className="text-xl">{count}</strong></div>)}</div></section>}

            {state.phase === "finished" && <Podium ranking={state.ranking} />}
          </div>

          <aside className="space-y-6">
            <section className="surface p-6 sm:p-7"><div className="flex items-center justify-between"><div><p className="eyebrow">Sua turma</p><h2 className="mt-1 text-xl font-black">Participantes</h2></div><span className="flex items-center gap-1.5 rounded-full bg-[#e7f8ef] px-3 py-1.5 text-xs font-black text-[#27805a]"><Users size={15} /> {connectedPlayers.length} online</span></div><div className="mt-5 space-y-2.5">{state.players.length ? state.players.map((player, index) => <div key={player.id} className={`flex items-center gap-3 rounded-2xl bg-paper px-3 py-2.5 ${player.connected ? "" : "opacity-50"}`}><span className={`grid h-9 w-9 place-items-center rounded-xl font-black ${["bg-[#eee8ff] text-plum", "bg-[#e7f8ef] text-[#27805a]", "bg-[#fff0dd] text-[#ad7518]"][index % 3]}`}>{player.nickname.charAt(0).toUpperCase()}</span><span className="min-w-0 flex-1 truncate text-sm font-bold">{player.nickname}</span><span className={`h-2.5 w-2.5 rounded-full ${player.connected ? "bg-mint" : "bg-muted/35"}`} title={player.connected ? "Conectado" : "Desconectado"} /></div>) : <p className="py-5 text-center text-sm text-muted">Os alunos aparecem aqui ao entrar.</p>}</div></section>
            <section className="surface p-6 sm:p-7"><div className="flex items-center justify-between"><div><p className="eyebrow">Pontuação</p><h2 className="mt-1 text-xl font-black">Ranking ao vivo</h2></div><Crown size={23} className="text-[#b88416]" /></div><div className="mt-5"><Leaderboard ranking={state.ranking} /></div></section>
            <div className="rounded-[24px] bg-[#e9e4ff] p-6"><h3 className="flex items-center gap-2 font-black text-plum"><ExternalLink size={19} /> Dica para projetar</h3><p className="mt-2 text-sm leading-relaxed text-ink/70">Use a tela cheia do navegador para mostrar o código e acompanhar a turma no datashow.</p></div>
          </aside>
        </div>
      </div>
    </TeacherShell>
  );
}
