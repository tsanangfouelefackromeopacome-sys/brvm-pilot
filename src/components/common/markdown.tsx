import { Fragment } from "react";
import { cn } from "@/lib/utils";

/**
 * Rendu Markdown minimal et SÛR (aucun HTML brut interprété) :
 * titres ##/###, listes « - », paragraphes, **gras**.
 * Le texte est toujours inséré comme texte React (protection XSS).
 */
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-semibold text-foreground">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const blocks = content.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <div className={cn("space-y-4 text-[15px] leading-7 text-foreground/85", className)}>
      {blocks.map((block, i) => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("### ")) {
          return <h4 key={i} className="pt-2 text-base font-semibold text-foreground">{inline(trimmed.slice(4))}</h4>;
        }
        if (trimmed.startsWith("## ")) {
          return <h3 key={i} className="pt-3 text-lg font-semibold text-foreground">{inline(trimmed.slice(3))}</h3>;
        }
        const lines = trimmed.split("\n");
        if (lines.every((l) => l.trim().startsWith("- "))) {
          return (
            <ul key={i} className="ml-1 space-y-1.5">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-gold" aria-hidden />
                  <span>{inline(l.trim().slice(2))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}
