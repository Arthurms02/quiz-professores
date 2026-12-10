"use client";

import {useEffect, useState} from "react";
import Link from "next/link";
import {useParams} from "next/navigation";
import {ArrowLeft, ArrowRight, CheckCircle2, CircleHelp, Clock3, Flame, Heart, Medal, RotateCcw, Sparkles, Users, WifiOff} from "lucide-react";
import {Brand} from "@/components/Brand";
import {TimerBar} from "@/components/TimerBar";
import {AnswerButton} from "@/components/AnswerButton";
import {Leaderboard} from "@/components/Leaderboard";
import {Podium} from "@/components/Podium";
import {QuestionContent} from "@/components/QuestionContent";
import {useGameSocket} from "@/hooks/useGameSocket";

export default function PlayPage() {
  const params = useParams<{roomCode: string}>();
  const roomCode = params.roomCode.toUpperCase();
  const [nickname, setNickname] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setNickname(sessionStorage.getItem(`quiz:nickname:${roomCode}`));
    setReady(true);
  }, [roomCode]);
  const {state, submitAnswer, retry, clearActionError} = useGameSocket({roomCode, role: "player", identifier: nickname});
  const connectedPlayers = state.players.filter((player) => player.connected);
  const ownRanking = state.ranking.find((entry) => entry.nickname === nickname);
  const answerCorrect = state.answer?.correct ?? (state.answer?.selectedIndex != null && state.results ? state.answer.selectedIndex === state.results.indice_correto : null);

  if (!ready) return <div className="grid min-h-screen place-items-center text-plum">Carregando sala...</div>;
  if (!nickname) return (
    <main className="grid min-h-screen place-items-center px-5"><div className="surface max-w-md p-8 text-center"><CircleHelp className="mx-auto text-plum" size={43} /><h1 className="mt-5 text-2xl font-black">Qual é o seu apelido?</h1><p className="mt-2 text-muted">Entre pela página inicial para participar desta sala.</p><Link href="/" className="tap-primary mt-6 w-full">Ir para o início <ArrowRight size={18} /></Link></div></main>
  );

  return (
    <main className="min-h-screen bg-[#f8f7f3]">
      <div className="mx-auto max-w-3xl px-4 pb-12 sm:px-7">
        <header className="flex items-center justify-between py-5 sm:py-7"><Brand /><span className="rounded-full bg-white px-4 py-2 text-xs font-black tracking-[.14em] text-plum shadow-sm">SALA {roomCode}</span></header>

        {state.connection === "error" && (
          <section className="surface enter-up mt-12 p-7 text-center sm:p-10" role="alert"><WifiOff className="mx-auto text-coral" size={45} /><h1 className="mt-4 text-2xl font-black">Não conseguimos entrar na sala</h1><p className="mx-auto mt-3 max-w-md text-muted">{state.connectionError}</p><div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><button onClick={retry} className="tap-primary"><RotateCcw size={18} /> Tentar novamente</button><Link href="/" className="tap-light"><ArrowLeft size={18} /> Voltar ao início</Link></div></section>
        )}
        {state.connection !== "error" && (
          <>
            {state.connection !== "connected" && <div className="mb-5 flex items-center gap-3 rounded-2xl bg-[#fff3dc] px-4 py-3 text-sm font-bold text-[#926516]" role="status"><WifiOff size={18} /> {state.connection === "reconnecting" ? "A conexão caiu. Voltando para a sala..." : "Conectando à sala..."}</div>}
            {state.actionError && <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-[#fff0ee] px-4 py-3 text-sm font-bold text-[#ac4244]" role="alert"><span>{state.actionError}</span><button onClick={clearActionError} className="text-lg" aria-label="Fechar aviso">×</button></div>}

            {state.phase === "lobby" && (
              <div className="enter-up pt-7 sm:pt-12">
                <div className="relative overflow-hidden rounded-[32px] bg-[#28244e] px-6 py-10 text-center text-white sm:px-12 sm:py-14">
                  <span className="float-slow absolute left-5 top-7 text-3xl">✦</span><span className="float-slower absolute right-7 top-12 text-3xl">✧</span>
                  <div className="mx-auto grid h-20 w-20 place-items-center rounded-[26px] bg-plum text-4xl font-black shadow-[0_8px_0_#4933b6]">{nickname.charAt(0).toUpperCase()}</div>
                  <span className="mt-7 inline-block rounded-full bg-white/15 px-4 py-1.5 text-xs font-black uppercase tracking-widest">Você está na sala!</span>
                  <h1 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">Mandou bem, {nickname}!</h1>
                  <p className="mx-auto mt-3 max-w-md text-base text-white/75">Aguardando o professor iniciar. Enquanto isso, chame a turma para jogar junto!</p>
                  <div className="mt-8 inline-flex items-center gap-2 rounded-2xl bg-white/10 px-5 py-3 text-sm font-bold"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-mint" /> A partida começa já já</div>
                </div>
                <section className="surface mt-6 p-5 sm:p-7"><div className="mb-5 flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-black"><Users size={20} className="text-plum" /> Sua turma</h2><span className="rounded-full bg-[#eee8ff] px-3 py-1 text-xs font-black text-plum">{connectedPlayers.length} online</span></div><div className="flex flex-wrap gap-3">{connectedPlayers.map((player, index) => <div key={player.id} className="flex items-center gap-2.5 rounded-full bg-paper py-1.5 pl-1.5 pr-4 text-sm font-bold"><span className={`grid h-9 w-9 place-items-center rounded-full font-black ${["bg-[#eee8ff] text-plum", "bg-[#e9f7f0] text-[#278d64]", "bg-[#fff0dd] text-[#ba7e13]", "bg-[#eaf4ff] text-[#3984cd]"][index % 4]}`}>{player.nickname.charAt(0).toUpperCase()}</span>{player.nickname}{player.nickname === nickname && <span className="text-xs text-plum">você</span>}</div>)}</div></section>
              </div>
            )}

            {state.phase === "question" && state.question && (
              <div className="enter-up space-y-5 pt-5 sm:pt-9">
                <div className="sticky top-0 z-20 -mx-4 border-b border-ink/10 bg-[#f8f7f3]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border"><TimerBar deadlineAt={state.deadlineAt} totalSeconds={state.question.tempo_limite} /></div>
                <div className="surface p-5 sm:p-7"><div className="mb-5 flex items-center justify-between gap-3"><span className="rounded-full bg-[#eee8ff] px-4 py-2 text-xs font-black uppercase tracking-widest text-plum">Questão {state.questionNumber} de {state.totalQuestions}</span><span className="flex items-center gap-1.5 text-sm font-black text-muted"><Flame size={18} className="text-coral" /> Vamos lá!</span></div><div className="mt-8 text-[clamp(1.2rem,4vw,1.65rem)] font-bold leading-relaxed tracking-tight"><QuestionContent text={state.question.enunciado} /></div></div>
                <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">{state.question.opcoes.map((option, index) => <AnswerButton key={index} index={index} text={option} onClick={() => submitAnswer(index)} disabled={Boolean(state.answer) || state.connection !== "connected"} selected={state.answer?.selectedIndex === index} />)}</div>
                {state.answer ? <div className={`flex items-center gap-3 rounded-2xl px-5 py-4 text-sm font-bold ${state.answer.correct === true ? "bg-[#e7f8ef] text-[#27805a]" : state.answer.correct === false ? "bg-[#fff0ee] text-[#ad4745]" : "bg-[#eee8ff] text-plum"}`} role="status"><CheckCircle2 size={22} /> {state.answer.correct === true ? `Acertou! +${state.answer.points?.toLocaleString("pt-BR")} pontos. Aguarde o ranking.` : state.answer.correct === false ? "Quase lá! Agora é esperar o fim da rodada." : state.answer.accepted ? "Resposta registrada! Aguardando resultado..." : "Enviando resposta..."}</div> : <p className="text-center text-sm font-medium text-muted">Escolha a alternativa que faz mais sentido. Você consegue! 💜</p>}
              </div>
            )}

            {state.phase === "results" && (
              <div className="enter-up space-y-5 pt-7 sm:pt-10">
                <div className={`surface p-7 text-center sm:p-10 ${answerCorrect === true ? "!bg-[#ecfaf2]" : answerCorrect === false ? "!bg-[#fff0ee]" : "!bg-[#f2efff]"}`}>
                  <div className={`mx-auto grid h-20 w-20 place-items-center rounded-[26px] ${answerCorrect === true ? "bg-[#c7f0d8] text-[#27805a]" : answerCorrect === false ? "bg-[#ffd8d2] text-[#bc5a50]" : "bg-[#e3dbff] text-plum"}`}>{answerCorrect === true ? <CheckCircle2 size={38} /> : answerCorrect === false ? <Heart size={38} /> : <Clock3 size={38} />}</div>
                  <p className="eyebrow mt-6">Questão {state.questionNumber} concluída</p>
                  <h1 className="mt-2 text-3xl font-black sm:text-4xl">{answerCorrect === true ? "Você acertou!" : answerCorrect === false ? "Quase lá!" : "Rodada encerrada"}</h1>
                  <p className="mx-auto mt-3 max-w-md text-muted">{answerCorrect === true ? "Muito bem! Cada acerto fortalece o que você aprendeu." : answerCorrect === false ? "Errar também faz parte. Agora você já sabe um pouco mais!" : "A próxima questão é uma nova chance de brilhar."}</p>
                  {state.answer?.points != null && <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xl font-black text-plum"><Sparkles size={23} /> +{state.answer.points.toLocaleString("pt-BR")} pontos</div>}
                  {ownRanking && <p className="mt-4 flex items-center justify-center gap-2 text-sm font-black text-ink"><Medal size={17} className="text-gold" /> Você está em {ownRanking.posicao}º lugar</p>}
                </div>
                {state.question && state.results && <div className="surface p-5 sm:p-6"><p className="text-xs font-black uppercase tracking-widest text-muted">Resposta correta</p><div className="mt-2 text-lg font-black text-[#27805a]">{"ABCDE"[state.results.indice_correto]} · <QuestionContent text={state.question.opcoes[state.results.indice_correto]} compact /></div></div>}
                <div className="surface p-5 sm:p-7"><div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black">Ranking da turma</h2><span className="text-sm font-bold text-muted">Ao vivo</span></div><Leaderboard ranking={state.ranking} highlight={nickname} /></div>
                <p className="pb-4 text-center text-sm font-medium text-muted">Aguardando o professor seguir para a próxima questão...</p>
              </div>
            )}

            {state.phase === "finished" && <div className="enter-up space-y-6 pt-6 sm:pt-10"><Podium ranking={state.ranking} highlight={nickname} /><Link href="/" className="tap-primary w-full">Voltar ao início <ArrowRight size={18} /></Link></div>}
          </>
        )}
      </div>
    </main>
  );
}
