import Link from "next/link";
import { formatPct } from "@/lib/format";
import { HIGH_YIELD_PCT, type SectorYield } from "@/lib/market/sector-yields";
import { ScrollRegion } from "@/components/ui/scroll-region";

function Row({ s, strong }: { s: SectorYield; strong?: boolean }) {
  return (
    <tr className={strong ? "border-t-2 font-medium" : undefined}>
      <th scope="row" className="px-1 py-2.5 text-left font-[inherit]">
        {s.sector}
      </th>
      <td className="tabular px-1 py-2.5 text-right">
        {s.counted} sur {s.listed}
      </td>
      <td className="tabular px-1 py-2.5 text-right">{formatPct(s.median)}</td>
      <td className="tabular px-1 py-2.5 text-right text-muted-foreground">
        {s.min !== null && s.max !== null
          ? `${formatPct(s.min)} à ${formatPct(s.max)}`
          : "—"}
      </td>
    </tr>
  );
}

/** Tableau du rendement net par secteur (médiane, écart), avec la méthode. */
export function SectorYieldsTable({
  sectors,
  market,
  high,
}: {
  sectors: SectorYield[];
  market: SectorYield;
  high: { symbol: string; netYield: number }[];
}) {
  return (
    <>
      <ScrollRegion
        label="Rendement net par secteur, tableau défilant"
        className="-mx-1 overflow-x-auto"
      >
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="px-1 py-2 text-left font-medium">
                Secteur
              </th>
              <th scope="col" className="px-1 py-2 text-right font-medium">
                Actions comptées
              </th>
              <th scope="col" className="px-1 py-2 text-right font-medium">
                Rendement net médian
              </th>
              <th scope="col" className="px-1 py-2 text-right font-medium">
                Écart
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sectors.map((s) => (
              <Row key={s.sector} s={s} />
            ))}
            <Row s={market} strong />
          </tbody>
        </table>
      </ScrollRegion>
      {high.length > 0 && (
        <p className="mt-3 text-xs">
          Rendement publié de plus de {HIGH_YIELD_PCT} % :{" "}
          {high.map((h, i) => (
            <span key={h.symbol}>
              {i > 0 && ", "}
              <Link
                href={`/marche/${h.symbol}`}
                className="font-medium underline underline-offset-2"
              >
                {h.symbol}
              </Link>{" "}
              ({formatPct(h.netYield)})
            </span>
          ))}
          . Un tel niveau vient en général d&apos;une distribution très élevée
          ou exceptionnelle : vérifiez l&apos;historique des dividendes de la
          société avant d&apos;en tirer une conclusion.
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Rendement net d&apos;une action : dernier dividende net ÷ cours, publié
        dans le Bulletin Officiel de la Cote. Ne sont comptées que les actions
        dont le dernier dividende a été versé il y a 18 mois au plus ; les
        actions sans dividende récent ne le sont pas. Médiane : la moitié des
        actions comptées a un rendement plus élevé, l&apos;autre moitié un
        rendement plus faible ; contrairement à une moyenne, une valeur isolée
        ne la fausse pas. Un dividende passé ne garantit pas les suivants.
      </p>
    </>
  );
}
