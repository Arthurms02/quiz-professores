import {Crown, Medal, Sparkles} from "lucide-react";
import type {RankingEntry} from "@/types/game";
import {Leaderboard} from "./Leaderboard";

export function Podium({ranking, highlight}: {ranking: RankingEntry[]; highlight?: string}) {
  const places = [ranking[1], ranking[0], ranking[2]];
  const styles = [
    "h-32 bg-[#dce6f4] border-[#aebed4]",
    "h-44 bg-[#ffe4a0] border-[#e6b954]",
    "h-24 bg-[#f6d7c5] border-[#d8a98a]",
  ];
  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-[28px] bg-[#28244e] px-5 pb-6 pt-10 text-center text-white sm:px-8">
        <Sparkles className="absolute left-6 top-7 text-gold/70 float-slow" size={27} />
        <Sparkles className="absolute right-8 top-16 text-mint/80 float-slower" size={20} />
        <span className="eyebrow !text-gold">Fim de jogo</span>
        <h2 className="mt-2 text-3xl font-black sm:text-4xl">Que partida incrível!</h2>
        <p className="mt-2 text-white/70">Cada resposta é mais um passo no aprendizado.</p>
        <div className="mt-9 grid grid-cols-3 items-end gap-2 sm:gap-4">
          {places.map((entry, index) => (
            <div key={index} className="min-w-0">
              {entry ? (
                <>
                  <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-white/15 text-xl font-black sm:h-16 sm:w-16 sm:text-2xl">
                    {entry.nickname.slice(0, 1).toUpperCase()}
                  </div>
                  <p className="truncate text-sm font-black sm:text-base">{entry.nickname}</p>
                  <p className="mb-3 text-xs font-bold text-white/65">{entry.score.toLocaleString("pt-BR")} pts</p>
                </>
              ) : <div className="h-[74px]" />}
              <div className={`flex flex-col items-center justify-start rounded-t-2xl border-t-4 pt-4 text-ink ${styles[index]}`}>
                {index === 1 ? <Crown size={29} fill="currentColor" /> : <Medal size={25} />}
                <span className="mt-1 text-xl font-black">{[2, 1, 3][index]}º</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="surface p-5 sm:p-7">
        <h3 className="mb-4 text-xl font-black">Ranking completo</h3>
        <Leaderboard ranking={ranking} highlight={highlight} />
      </div>
    </div>
  );
}
