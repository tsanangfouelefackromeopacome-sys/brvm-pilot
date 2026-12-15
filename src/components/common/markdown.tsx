import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Rendu Markdown minimal et SÛR (aucun HTML brut interprété) :
 * titres ##/###, listes « - » et « 1. », encadrés « > », tableaux « | a | b | »,
 * paragraphes, **gras**.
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

const ORDERED = /^\d{1,2}[.)]\s+/;
const TABLE_SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

function cells(line: string) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

type Segment = { kind: "p" | "ul" | "ol"; lines: string[] };

function List({ ordered, children }: { ordered: boolean; children: ReactNode }) {
  return ordered ? <ol className="space-y-1">{children}</ol> : <ul className="space-y-1">{children}</ul>;
}

/** Regroupe les lignes d'un encadré en paragraphes et listes (« - » ou « 1. »). */
function segments(body: string[]): Segment[] {
  const out: Segment[] = [];
  for (const raw of body) {
    const l = raw.trim();
    if (!l) {
      out.push({ kind: "p", lines: [] });
      continue;
    }
    const kind = l.startsWith("- ") ? "ul" : ORDERED.test(l) ? "ol" : "p";
    const last = out[out.length - 1];
    if (last && last.kind === kind && (kind !== "p" || last.lines.length)) last.lines.push(l);
    else out.push({ kind, lines: [l] });
  }
  return out.filter((s) => s.lines.length);
}

/** Encadré : « > **Exemple** … ». Un titre commençant par « Attention » prend la couleur d'alerte. */
function Callout({ lines }: { lines: string[] }) {
  const body = lines.map((l) => l.replace(/^>\s?/, ""));
  const warning = /^\*\*(attention|piège|danger|prudence)/i.test(body[0] ?? "");
  const title = /^\*\*[^*]+\*\*$/.test(body[0]?.trim() ?? "") ? body[0].trim().slice(2, -2) : null;
  return (
    <aside
      className={cn(
        "space-y-2 rounded-xl border-l-4 px-4 py-3 text-[14.5px] leading-6",
        warning ? "border-l-amber-500 bg-amber-500/10" : "border-l-gold bg-gold-soft",
      )}
    >
      {title && <p className="font-semibold text-foreground">{title}</p>}
      {segments(title ? body.slice(1) : body).map((s, i) =>
        s.kind === "p" ? (
          <p key={i}>{inline(s.lines.join(" "))}</p>
        ) : (
          <List key={i} ordered={s.kind === "ol"}>
            {s.lines.map((l, j) => (
              <li key={j} className="flex gap-2">
                {s.kind === "ul" ? (
                  <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-foreground/50" aria-hidden />
                ) : (
                  <span className="tabular w-5 shrink-0 font-semibold text-foreground/70">{l.match(/^\d{1,2}/)?.[0]}.</span>
                )}
                <span>{inline(s.kind === "ul" ? l.slice(2) : l.replace(ORDERED, ""))}</span>
              </li>
            ))}
          </List>
        ),
      )}
    </aside>
  );
}

function Table({ lines }: { lines: string[] }) {
  const [head, , ...rows] = lines;
  const headers = cells(head);
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="bg-muted/60">
          <tr>
            {headers.map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2 font-semibold text-foreground">
                {inline(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {cells(r).map((c, j) => (
                <td key={j} className="tabular px-3 py-2 align-top">
                  {inline(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * headingLevel : niveau HTML des titres « ## » (3 par défaut, sous un titre de section) ;
 * 2 quand le texte suit directement le titre principal de la page (leçon).
 */
export function Markdown({ content, className, headingLevel = 3 }: { content: string; className?: string; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const Sub = headingLevel === 2 ? "h3" : "h4";
  const blocks = content.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <div className={cn("space-y-4 text-[15px] leading-7 text-foreground/85", className)}>
      {blocks.map((block, i) => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith("### ")) {
          return <Sub key={i} className="pt-2 text-base font-semibold text-foreground">{inline(trimmed.slice(4))}</Sub>;
        }
        if (trimmed.startsWith("## ")) {
          return <H key={i} className="pt-3 text-lg font-semibold text-foreground">{inline(trimmed.slice(3))}</H>;
        }
        const lines = trimmed.split("\n");
        if (lines.every((l) => l.trim().startsWith(">") || !l.trim())) {
          return <Callout key={i} lines={lines} />;
        }
        if (lines.length >= 3 && lines.every((l) => l.trim().startsWith("|")) && TABLE_SEPARATOR.test(lines[1].trim())) {
          return <Table key={i} lines={lines} />;
        }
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
        if (lines.every((l) => ORDERED.test(l.trim()))) {
          return (
            <ol key={i} className="ml-1 space-y-1.5">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="tabular mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-semibold text-gold-text">
                    {l.trim().match(/^\d{1,2}/)?.[0]}
                  </span>
                  <span>{inline(l.trim().replace(ORDERED, ""))}</span>
                </li>
              ))}
            </ol>
          );
        }
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}
