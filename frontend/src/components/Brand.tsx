import Link from "next/link";
import {Sparkles} from "lucide-react";

export function Brand({compact = false}: {compact?: boolean}) {
  return (
    <Link href="/" className="inline-flex shrink-0 items-center gap-2 font-black tracking-tight text-ink" aria-label="Quiz da Prof.ª Sinthia dias, ir para o início">
      <span className="grid h-10 w-10 place-items-center rounded-[14px] border-b-4 border-[#4933b6] bg-plum text-white"><Sparkles size={21} strokeWidth={2.7} /></span>
      {!compact && <span className="max-w-[112px] text-xs leading-tight sm:max-w-none sm:text-lg">Quiz da <span className="text-plum">Prof.ª Sinthia dias</span></span>}
    </Link>
  );
}
