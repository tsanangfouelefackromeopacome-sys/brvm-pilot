import Link from "next/link";
import {
  formatCompactFCFA,
  formatNumber,
  formatPct,
  trendClass,
} from "@/lib/format";
import { UNUSUAL_RULES, type UnusualMove } from "@/lib/market/unusual";
import { cn } from "@/lib/utils";

const times = (n: number) => `${formatNumber(n, 2).replace(/,00$/, "")} fois`;

/** Variations et volumes inhabituels d'une séance, avec la règle appliquée. */
export function UnusualMoves({
  moves,
  names,
}: {
  moves: UnusualMove[];
  names: Map<string, { symbol: string; companyName: string }>;
}) {
  const variations = moves
    .filter((m) => m.kind === "variation" && names.has(m.securityId))
    .slice(0, 8);
  const volumes = moves
    .filter((m) => m.kind === "volume" && names.has(m.securityId))
    .slice(0, 8);
  const { sessions, changeRatio, changeMinPct, volumeRatio, volumeMinValue } =
    UNUSUAL_RULES;
  const Name = ({ id }: { id: string }) => {
    const n = names.get(id)!;
    return (
      <span className="min-w-0">
        <Link
          href={`/marche/${n.symbol}`}
          className="font-medium hover:underline"
        >
          {n.symbol}
        </Link>
        <span className="block truncate text-xs text-muted-foreground">
          {n.companyName}
        </span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {variations.length + volumes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune variation ni aucun volume hors de l&apos;ordinaire à cette
          séance, selon la règle ci-dessous.
        </p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {variations.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">
                Variations inhabituelles
              </h3>
              <ul className="divide-y">
                {variations.map((m) => (
                  <li
                    key={m.securityId}
                    className="flex items-start justify-between gap-3 py-2.5 text-sm"
                  >
                    <Name id={m.securityId} />
                    <span className="shrink-0 text-right">
                      <span
                        className={cn(
                          "tabular font-medium",
                          trendClass(m.value),
                        )}
                      >
                        {formatPct(m.value, { signed: true })}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {times(m.ratio)} sa variation moyenne (
                        {formatPct(m.average)})
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {volumes.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Volumes inhabituels</h3>
              <ul className="divide-y">
                {volumes.map((m) => (
                  <li
                    key={m.securityId}
                    className="flex items-start justify-between gap-3 py-2.5 text-sm"
                  >
                    <Name id={m.securityId} />
                    <span className="shrink-0 text-right">
                      <span className="tabular font-medium">
                        {formatNumber(m.value)} titres
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {times(m.ratio)} sa moyenne ({formatNumber(m.average)}),{" "}
                        {formatCompactFCFA(m.tradedValue)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Règle : une variation au moins {changeRatio} fois supérieure à la
        variation moyenne de l&apos;action (en valeur absolue) sur ses{" "}
        {sessions} séances précédentes, et d&apos;au moins {changeMinPct} % ; un
        nombre de titres échangés au moins {volumeRatio} fois supérieur à sa
        moyenne sur {sessions} séances, pour au moins{" "}
        {formatCompactFCFA(volumeMinValue)} échangés. Simple constat statistique
        sur les chiffres de la BRVM : ce n&apos;est ni un signal ni un conseil,
        et la cause (résultats, dividende, opération sur le capital…) n&apos;est
        pas connue ici.
      </p>
    </div>
  );
}
