import { formatFCFA, formatNumber } from "@/lib/format";

/**
 * Répartition en barres horizontales (une seule teinte : la grandeur est portée
 * par la longueur, l'identité par le libellé). Lisible sur mobile et accessible.
 */
export function AllocationBars({ items, emptyLabel = "Aucune position." }: { items: { key: string; value: number; pct: number }[]; emptyLabel?: string }) {
  if (!items.length) return <p className="py-6 text-center text-sm text-muted-foreground">{emptyLabel}</p>;
  const max = Math.max(...items.map((i) => i.pct));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.key} title={`${i.key} : ${formatFCFA(i.value)} (${formatNumber(i.pct, 2)} %)`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{i.key}</span>
            <span className="tabular shrink-0 text-xs text-muted-foreground">
              {formatFCFA(i.value)} · <span className="font-medium text-foreground">{formatNumber(i.pct, 2)} %</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${max > 0 ? (i.pct / max) * 100 : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
