"use client";

import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowLeft, ArrowRight, Eye, EyeOff, GraduationCap, LockKeyhole, Sparkles} from "lucide-react";
import {Brand} from "@/components/Brand";
import {api, ApiError} from "@/services/api";

export default function TeacherLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const {token} = await api.login(username.trim(), password);
      sessionStorage.setItem("quiz:teacher:token", token);
      router.replace("/professor/dashboard");
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 401 ? "Usuário ou senha incorretos." : cause instanceof Error ? cause.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative grid min-h-screen overflow-hidden bg-[#f6f5f1] lg:grid-cols-2">
      <section className="relative z-10 flex flex-col px-5 py-6 sm:px-10 lg:px-16 lg:py-9">
        <div className="flex items-center justify-between"><Brand /><Link href="/" className="flex items-center gap-2 text-sm font-bold text-muted hover:text-plum"><ArrowLeft size={17} /> Voltar</Link></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-16">
          <span className="eyebrow flex items-center gap-2"><GraduationCap size={17} /> Área do professor</span>
          <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">Sua turma, sua próxima grande descoberta.</h1>
          <p className="mt-4 text-base text-muted">Entre para preparar questões e conduzir o quiz ao vivo.</p>
          <form onSubmit={submit} className="mt-10 space-y-5">
            <div><label htmlFor="username" className="label">Usuário</label><input id="username" value={username} onChange={(event) => setUsername(event.target.value)} required autoComplete="username" className="field min-h-14" placeholder="Seu usuário" /></div>
            <div><label htmlFor="password" className="label">Senha</label><div className="relative"><input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" className="field min-h-14 pr-14" placeholder="Sua senha" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted hover:text-plum" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button></div></div>
            {error && <p role="alert" className="rounded-xl bg-[#fff0ee] px-4 py-3 text-sm font-bold text-[#ac4244]">{error}</p>}
            <button type="submit" disabled={busy} className="tap-primary min-h-14 w-full text-base">{busy ? "Entrando..." : "Entrar no painel"} <ArrowRight size={19} /></button>
          </form>
          <p className="mt-8 flex items-center gap-2 text-xs font-medium text-muted"><LockKeyhole size={15} /> Acesso reservado para professores.</p>
        </div>
      </section>
      <section className="relative hidden items-center justify-center overflow-hidden bg-[#292450] px-16 lg:flex" aria-hidden="true"><div className="absolute inset-0 opacity-20 dot-grid" /><div className="relative w-full max-w-lg"><Sparkles className="float-slow absolute -left-7 -top-20 text-gold" size={52} /><div className="rotate-[-5deg] rounded-[36px] bg-white p-8 shadow-[20px_22px_0_#8f7bff]"><span className="eyebrow">Ao vivo com sua turma</span><h2 className="mt-5 text-3xl font-black">Uma pergunta pode mudar toda a aula.</h2><div className="mt-7 space-y-3"><div className="rounded-2xl bg-[#eee8ff] p-5 font-black text-plum">01 &nbsp; Prepare suas questões</div><div className="rounded-2xl bg-[#e8f8f0] p-5 font-black text-[#26845d]">02 &nbsp; Compartilhe o código</div><div className="rounded-2xl bg-[#fff2da] p-5 font-black text-[#b18022]">03 &nbsp; Celebre o aprendizado</div></div></div><div className="float-slower absolute -bottom-14 -right-8 rounded-2xl bg-gold px-5 py-4 font-black text-ink shadow-xl">✦ Engajamento em cada rodada</div></div></section>
    </main>
  );
}
