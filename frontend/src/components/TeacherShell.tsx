"use client";

import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowLeft, BookOpenCheck, LogOut, MonitorPlay, Sparkles} from "lucide-react";
import {Brand} from "./Brand";

export function TeacherShell({children, roomCode, active}: {children: React.ReactNode; roomCode?: string | null; active: "dashboard" | "live"}) {
  const router = useRouter();
  const logout = () => {
    sessionStorage.removeItem("quiz:teacher:token");
    sessionStorage.removeItem("quiz:teacher:room");
    router.replace("/professor/login");
  };
  return (
    <div className="min-h-screen bg-[#f7f7f3] lg:flex">
      <aside className="relative flex shrink-0 flex-col overflow-hidden bg-ink px-5 py-5 text-white lg:sticky lg:top-0 lg:h-screen lg:w-[250px] lg:px-6 lg:py-8">
        <div className="pointer-events-none absolute -right-20 top-32 h-48 w-48 rounded-full bg-plum/20 blur-3xl" />
        <div className="flex items-center justify-between lg:block"><div className="rounded-xl bg-white px-2 py-1.5 lg:inline-block"><Brand /></div><Link href="/" className="text-xs font-bold text-white/70 lg:hidden"><ArrowLeft size={18} /></Link></div>
        <p className="mt-4 hidden text-xs font-bold uppercase tracking-[.18em] text-white/45 lg:block">Espaço do professor</p>
        <nav className="mt-5 flex gap-2 lg:mt-12 lg:flex-col" aria-label="Navegação do professor">
          <Link href="/professor/dashboard" className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${active === "dashboard" ? "bg-white text-ink" : "text-white/65 hover:bg-white/10 hover:text-white"}`}><BookOpenCheck size={19} /> Preparar aula</Link>
          {roomCode && <Link href={`/professor/sala/${roomCode}`} className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-bold transition ${active === "live" ? "bg-white text-ink" : "text-white/65 hover:bg-white/10 hover:text-white"}`}><MonitorPlay size={19} /> Sala ao vivo</Link>}
        </nav>
        <div className="mt-auto hidden lg:block"><div className="mb-6 rounded-2xl bg-white/10 p-4"><Sparkles size={20} className="text-gold" /><p className="mt-3 text-sm font-bold">Uma aula inesquecível começa com uma boa pergunta.</p></div><button onClick={logout} className="flex items-center gap-2 text-sm font-bold text-white/60 transition hover:text-white"><LogOut size={18} /> Sair da conta</button></div>
      </aside>
      <main className="min-w-0 flex-1 px-4 pb-14 pt-8 sm:px-8 lg:px-10 lg:pt-10 xl:px-14">{children}<button onClick={logout} className="mt-12 flex items-center gap-2 text-sm font-bold text-muted lg:hidden"><LogOut size={17} /> Sair da conta</button></main>
    </div>
  );
}
