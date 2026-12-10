"use client";

import {useEffect, useState} from "react";
import {Clock3} from "lucide-react";

export function TimerBar({deadlineAt, totalSeconds}: {deadlineAt: number | null; totalSeconds: number}) {
  const [remaining, setRemaining] = useState(totalSeconds);
  useEffect(() => {
    if (deadlineAt === null) return;
    const update = () => setRemaining(Math.max(0, (deadlineAt - Date.now()) / 1000));
    update();
    const interval = setInterval(update, 100);
    return () => clearInterval(interval);
  }, [deadlineAt]);
  const percent = Math.min(100, Math.max(0, (remaining / Math.max(1, totalSeconds)) * 100));
  const urgent = remaining <= 5;
  return (
    <div className="w-full" aria-label={`Tempo restante: ${Math.ceil(remaining)} segundos`}>
      <div className="mb-2 flex items-center justify-between text-sm font-black">
        <span className="flex items-center gap-2 text-muted"><Clock3 size={17} /> Tempo para responder</span>
        <span className={urgent ? "text-coral" : "text-plum"}>{Math.ceil(remaining)}s</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-ink/10">
        <div className={`h-full rounded-full transition-[width] duration-100 ${urgent ? "bg-coral" : "bg-plum"}`} style={{width: `${percent}%`}} />
      </div>
    </div>
  );
}
