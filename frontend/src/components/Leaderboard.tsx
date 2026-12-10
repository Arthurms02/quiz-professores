import {Crown, Medal} from "lucide-react";
import type {RankingEntry} from "@/types/game";

export function Leaderboard({ranking, highlight}: {ranking: RankingEntry[]; highlight?: string}) {
  if (!ranking.length) return <p className="py-8 text-center text-muted">O ranking aparece depois da primeira rodada.</p>;
  return (
    <ol className="space-y-2.5">
      {ranking.map((entry) => {
        const isYou = entry.nickname === highlight;
        return (
          <li key={`${entry.posicao}-${entry.nickname}`} className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 ${isYou ? "bg-[#eee8ff] ring-2 ring-plum/30" : "bg-paper"}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-black ${entry.posicao === 1 ? "bg-gold text-ink" : "bg-white text-muted"}`}>
              {entry.posicao === 1 ? <Crown size={19} fill="currentColor" /> : entry.posicao <= 3 ? <Medal size={19} /> : entry.posicao}
            </span>
            <span className="min-w-0 flex-1 truncate font-extrabold">{entry.nickname}{isYou && <span className="ml-2 text-xs font-bold text-plum">VOCÊ</span>}</span>
            <span className="font-black tabular-nums text-plum">{entry.score.toLocaleString("pt-BR")} <span className="text-xs text-muted">pts</span></span>
          </li>
        );
      })}
    </ol>
  );
}
