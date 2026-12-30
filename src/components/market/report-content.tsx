import { fmtNum, fmtPct, longDate, type ReportData, type ReportMove } from "@/lib/market/reports";
import { cn } from "@/lib/utils";

/** Résumé d'un bilan : paragraphes séparés par une ligne vide. */
export function ReportSummary({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("space-y-3 text-[15px] leading-relaxed text-foreground/90", className)}>
      {text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, k) => (
          <p key={k}>{p}</p>
        ))}
    </div>
  );
}

/** Résumé détaillé replié sous la légende courte : le bilan en image dit déjà l'essentiel. */
export function ReportDetails({ text, note, className }: { text: string; note?: React.ReactNode; className?: string }) {
  return (
    <details className={cn("group rounded-xl border bg-muted/20 px-4 py-3", className)}>
      <summary className="cursor-pointer text-sm font-medium text-muted-foreground transition-colors select-none hover:text-foreground">
        Lire le résumé détaillé
      </summary>
      <ReportSummary text={text} className="mt-3" />
      {note && <p className="mt-3 text-xs text-muted-foreground">{note}</p>}
    </details>
  );
}

function tone(v: number | null) {
  return v === null || v === 0 ? "text-muted-foreground" : v > 0 ? "text-positive" : "text-negative";
}

function MovesTable({ caption, moves }: { caption: string; moves: ReportMove[] }) {
  if (!moves.length) return null;
  return (
    <table className="w-full text-sm">
      <caption className="mb-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Titre</th>
          <th scope="col">Dernier cours</th>
          <th scope="col">Variation</th>
        </tr>
      </thead>
      <tbody>
        {moves.map((m) => (
          <tr key={m.symbol} className="border-t first:border-t-0">
            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
              <span className="font-semibold">{m.symbol}</span> <span className="text-muted-foreground">{m.name}</span>
            </th>
            <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{m.close !== null ? `${fmtNum(m.close)} FCFA` : "—"}</td>
            <td className={cn("py-1.5 text-right font-medium whitespace-nowrap tabular-nums", tone(m.changePct))}>{fmtPct(m.changePct)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Les chiffres de l'image en tableaux (lisibles par les lecteurs d'écran et faciles à copier). */
export function ReportFigures({ data }: { data: ReportData }) {
  const period = data.kind === "seance" ? "séance" : "mois";
  return (
    <div className="space-y-5">
      {data.indices.length > 0 && (
        <table className="w-full text-sm">
          <caption className="mb-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">Indices ({period})</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Indice</th>
              <th scope="col">Valeur</th>
              <th scope="col">Variation</th>
            </tr>
          </thead>
          <tbody>
            {data.indices.map((i) => (
              <tr key={i.code} className="border-t first:border-t-0">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {i.name}
                </th>
                <td className="py-1.5 pr-2 text-right tabular-nums">{fmtNum(i.value, 2)}</td>
                <td className={cn("py-1.5 text-right font-medium tabular-nums", tone(i.changePct))}>{fmtPct(i.changePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <MovesTable caption={data.kind === "seance" ? "Plus fortes hausses" : "Top 5 du mois"} moves={data.gainers} />
        <MovesTable caption={data.kind === "seance" ? "Plus fortes baisses" : "Flop 5 du mois"} moves={data.losers} />
      </div>
      {data.kind === "mois" && data.news.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Faits marquants du mois</h3>
          <ul className="space-y-1.5 text-sm">
            {data.news.map((n) => (
              <li key={n.id} className="flex gap-3">
                <span className="w-24 shrink-0 text-gold-text tabular-nums">{longDate(n.date).split(" ").slice(1, 3).join(" ")}</span>
                <span>{n.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Texte alternatif de l'image : l'essentiel en une phrase. */
export function reportImageAlt(data: ReportData, title: string) {
  const lead = data.indices[0];
  const parts = [title];
  if (lead) parts.push(`${lead.name} ${fmtPct(lead.changePct)}`);
  parts.push(`${data.up} hausses, ${data.down} baisses`);
  if (data.gainers[0]) parts.push(`plus forte hausse ${data.gainers[0].symbol} ${fmtPct(data.gainers[0].changePct)}`);
  if (data.losers[0]) parts.push(`plus forte baisse ${data.losers[0].symbol} ${fmtPct(data.losers[0].changePct)}`);
  return `Image du bilan : ${parts.join(", ")}.`.replace(/\u00a0/g, " ");
}
