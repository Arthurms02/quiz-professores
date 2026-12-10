import {Circle, Diamond, Pentagon, Square, Triangle} from "lucide-react";
import {QuestionContent} from "./QuestionContent";

const designs = [
  {letter: "A", icon: Triangle, color: "bg-[#ef6a70] border-[#bd4352] text-white"},
  {letter: "B", icon: Diamond, color: "bg-[#5b9df2] border-[#3472c3] text-white"},
  {letter: "C", icon: Circle, color: "bg-[#edb640] border-[#c28c1d] text-ink"},
  {letter: "D", icon: Square, color: "bg-[#63c79d] border-[#329871] text-ink"},
  {letter: "E", icon: Pentagon, color: "bg-[#a58bed] border-[#7659c7] text-white"},
];

export function AnswerButton({
  index, text, onClick, disabled, selected, revealedCorrect,
}: {
  index: number;
  text: string;
  onClick: () => void;
  disabled?: boolean;
  selected?: boolean;
  revealedCorrect?: boolean;
}) {
  const design = designs[index];
  const Icon = design.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={`relative flex min-h-[104px] w-full items-center gap-4 rounded-[22px] border-b-[5px] px-5 py-4 text-left shadow-sm transition duration-150 active:translate-y-1 active:border-b-0 sm:min-h-[120px] ${design.color} ${disabled && !selected && !revealedCorrect ? "opacity-50" : "hover:brightness-[1.04]"} ${selected ? "ring-4 ring-ink/30 ring-offset-2" : ""} ${revealedCorrect ? "ring-4 ring-white ring-offset-2 ring-offset-[#63c79d]" : ""}`}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/25 text-lg font-black sm:h-12 sm:w-12">
        <Icon size={24} strokeWidth={2.6} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-lg font-black leading-snug sm:text-xl"><QuestionContent text={text} compact /></span>
      <span className="absolute right-3 top-3 rounded-full bg-white/25 px-2 py-0.5 text-xs font-black" aria-hidden="true">{design.letter}</span>
    </button>
  );
}
