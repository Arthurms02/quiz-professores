"use client";

import {useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {ArrowRight, BookOpenCheck, Gamepad2, GraduationCap, Hash, Sparkles, Users} from "lucide-react";
import {Brand} from "@/components/Brand";

export default function HomePage() {
  const router = useRouter();
  const [roomCode, setRoomCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");

  const join = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = roomCode.trim().toUpperCase();
    const name = nickname.trim();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setError("O código da sala tem 6 letras ou números.");
      return;
    }
    if (!name || name.length > 24) {
      setError("Escolha um apelido com até 24 caracteres.");
      return;
    }
    sessionStorage.setItem(`quiz:nickname:${code}`, name);
    setError("");
    router.push(`/jogar/${code}`);
  };

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 hero-glow" />
      <div className="pointer-events-none absolute right-0 top-0 hidden h-[490px] w-[42%] dot-grid opacity-55 lg:block" />
      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <header className="flex items-center justify-between py-6 sm:py-8">
          <Brand />
          <Link href="/professor/login" className="flex items-center gap-2 rounded-full border border-ink/10 bg-white px-4 py-2.5 text-xs font-extrabold text-ink transition hover:border-plum/40 hover:text-plum sm:text-sm">
            <GraduationCap size={17} /> <span className="sm:hidden">Professor</span><span className="hidden sm:inline">Área do professor</span>
          </Link>
        </header>

        <section className="grid min-h-[650px] items-center gap-12 pb-14 pt-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:pt-2">
          <div className="mx-auto w-full max-w-xl lg:mx-0">
            <span className="mb-6 inline-flex items-center gap-2 rounded-full bg-[#eee8ff] px-4 py-2 text-xs font-black uppercase tracking-[0.13em] text-plum"><Sparkles size={15} /> Aprender pode ser uma aventura</span>
            <h1 className="max-w-[610px] text-[clamp(3rem,6vw,5.5rem)] font-black leading-[.99] tracking-[-.055em] text-ink">
              Sua próxima <span className="relative whitespace-nowrap text-plum">descoberta<span className="absolute -bottom-1 left-1 right-1 h-2 -rotate-1 rounded-full bg-gold/80" /></span> começa aqui.
            </h1>
            <p className="mt-6 max-w-lg text-base font-medium leading-relaxed text-muted sm:text-lg">Entre na sala, responda no seu ritmo e veja o quanto você já aprendeu. A turma toda joga junto!</p>

            <form onSubmit={join} className="surface mt-9 space-y-4 p-5 sm:p-7" noValidate>
              <div className="flex items-center gap-3 border-b border-ink/10 pb-5">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#eee8ff] text-plum"><Gamepad2 size={24} /></span>
                <div><h2 className="text-xl font-black">Bora jogar?</h2><p className="text-sm text-muted">Só precisamos de duas coisinhas.</p></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="room-code" className="label">Código da sala</label>
                  <div className="relative"><Hash className="absolute left-4 top-1/2 -translate-y-1/2 text-plum" size={20} /><input id="room-code" value={roomCode} onChange={(event) => { setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)); setError(""); }} inputMode="text" autoComplete="off" maxLength={6} placeholder="ABC123" className="field pl-12 font-black uppercase tracking-[.18em]" required /></div>
                </div>
                <div>
                  <label htmlFor="nickname" className="label">Seu apelido</label>
                  <div className="relative"><Users className="absolute left-4 top-1/2 -translate-y-1/2 text-plum" size={20} /><input id="nickname" value={nickname} onChange={(event) => { setNickname(event.target.value); setError(""); }} maxLength={24} autoComplete="nickname" placeholder="Como quer ser chamado?" className="field pl-12" required /></div>
                </div>
              </div>
              {error && <p role="alert" className="rounded-xl bg-[#fff0ee] px-4 py-3 text-sm font-bold text-[#b54242]">{error}</p>}
              <button type="submit" className="tap-primary min-h-14 w-full text-base">Entrar na sala <ArrowRight size={20} /></button>
              <p className="text-center text-xs font-medium text-muted">Não precisa criar conta. É só entrar e se divertir.</p>
            </form>
          </div>

          <div className="relative mx-auto hidden h-[600px] w-full max-w-[520px] lg:block" aria-hidden="true">
            <div className="absolute left-[4%] top-[12%] h-[420px] w-[440px] rotate-[-9deg] rounded-[56px] bg-[#dcd2ff]" />
            <div className="absolute right-[2%] top-[17%] h-[410px] w-[430px] rotate-[8deg] rounded-[56px] bg-[#ffe4ae]" />
            <div className="absolute left-[12%] top-[15%] w-[400px] rotate-[-2deg] rounded-[40px] border-[10px] border-ink bg-white p-7 shadow-[16px_18px_0_#202747]">
              <div className="flex items-center justify-between"><span className="rounded-full bg-[#eee8ff] px-3 py-1 text-xs font-black text-plum">QUESTÃO 01 / 05</span><span className="rounded-full bg-[#fff0ee] px-3 py-1 text-sm font-black text-coral">⏱ 12s</span></div>
              <div className="mt-5 h-2 rounded-full bg-[#eee8ff]"><div className="h-2 w-3/4 rounded-full bg-plum" /></div>
              <h3 className="mt-8 text-2xl font-black leading-tight">Qual dessas ideias você aprendeu hoje?</h3>
              <div className="mt-7 grid gap-3">
                <div className="rounded-2xl border-b-4 border-[#bd4352] bg-[#ef6a70] px-5 py-4 font-black text-white">▲ &nbsp; A curiosidade abre caminhos</div>
                <div className="rounded-2xl border-b-4 border-[#3472c3] bg-[#5b9df2] px-5 py-4 font-black text-white">◆ &nbsp; Aprender é explorar</div>
                <div className="rounded-2xl border-b-4 border-[#c28c1d] bg-[#edb640] px-5 py-4 font-black">● &nbsp; Juntos vamos mais longe</div>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm font-bold text-muted"><BookOpenCheck size={18} className="text-mint" /> Cada resposta conta!</div>
            </div>
            <div className="float-slow absolute -left-6 top-14 rounded-2xl bg-white px-4 py-3 font-black text-ink shadow-card">✨ +1.850 pontos</div>
            <div className="float-slower absolute -right-7 bottom-16 rounded-2xl bg-[#dff7ea] px-5 py-3 font-black text-[#25805d] shadow-card">🏆 Você conseguiu!</div>
          </div>
        </section>

        <section className="grid gap-4 border-t border-ink/10 py-8 sm:grid-cols-3 sm:gap-8">
          {[{icon: Hash, title: "Digite o código", text: "O professor compartilha a sala com a turma."}, {icon: Gamepad2, title: "Escolha sua resposta", text: "Quatro opções, uma nova chance de aprender."}, {icon: Sparkles, title: "Celebre cada passo", text: "Veja seu progresso e torça pelos amigos."}].map(({icon: Icon, title, text}, index) => (
            <div key={title} className="flex items-start gap-4"><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${["bg-[#eee8ff] text-plum", "bg-[#e7f4ff] text-[#3b88d7]", "bg-[#fff1d1] text-[#b88416]"][index]}`}><Icon size={22} /></span><div><h3 className="font-black">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{text}</p></div></div>
          ))}
        </section>
      </div>
    </main>
  );
}
