import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function QuestionContent({text, compact = false}: {text: string; compact?: boolean}) {
  if (compact) {
    return (
      <span className="question-prose question-prose-compact min-w-0 break-words">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          allowedElements={["p", "strong", "em", "code", "br", "del"]}
          unwrapDisallowed
          components={{p: ({children}) => <span className="block whitespace-pre-wrap">{children}</span>}}
        >{text}</ReactMarkdown>
      </span>
    );
  }
  return (
    <div className="question-prose min-w-0 break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
