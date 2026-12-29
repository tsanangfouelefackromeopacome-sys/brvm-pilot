"use client";

import { useState } from "react";
import { NumberField, parseNumber } from "@/components/tools/number-field";
import { formatDate, formatFCFA, formatPct } from "@/lib/format";

/**
 * « Quel cours pour le rendement que vous visez ? » : cours = dernier dividende net ÷ rendement visé.
 * Calcul arithmétique sur le dernier dividende publié, qui ne garantit pas les suivants.
 */
export function YieldPriceEstimator({
  symbol,
  dividendNet,
  dividendDate,
  close,
}: {
  symbol: string;
  dividendNet: number;
  dividendDate: string | null;
  close: number | null;
}) {
  const [target, setTarget] = useState("");
  const pct = parseNumber(target);
  const valid = target.trim() !== "" && pct > 0 && pct <= 50;
  // Arrondi à l'unité inférieure : à ce cours ou en dessous, le rendement est au moins celui visé
  const price = valid ? Math.floor(dividendNet / (pct / 100) + 1e-9) : null;
  const gap =
    price !== null && close
      ? Math.round((price / close - 1) * 10_000) / 100
      : null;
  return (
    <div className="mt-4 rounded-xl border border-dashed p-4">
      <p className="text-sm font-medium">
        Quel cours pour le rendement que vous visez ?
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] sm:items-end">
        <NumberField
          id={`rendement-vise-${symbol}`}
          label="Rendement net visé"
          unit="%"
          value={target}
          onChange={setTarget}
          error={target.trim() && !valid ? "Entre 0 et 50 %." : undefined}
        />
        <p className="text-sm sm:pb-2.5" aria-live="polite">
          {price !== null ? (
            <>
              Pour un rendement net d&apos;au moins {formatPct(pct)}, le cours
              ne doit pas dépasser{" "}
              <strong className="tabular">{formatFCFA(price)}</strong>
              {gap !== null && (
                <span className="text-muted-foreground">
                  {" "}
                  ({formatPct(gap, { signed: true })} par rapport au dernier
                  cours)
                </span>
              )}
              .
            </>
          ) : (
            <span className="text-muted-foreground">
              Saisissez un rendement, par exemple 7.
            </span>
          )}
        </p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Calcul : dernier dividende net (
        {formatFCFA(dividendNet, { decimals: 2 })}
        {dividendDate ? `, payé le ${formatDate(dividendDate)}` : ""}) ÷
        rendement visé. Un dividende passé ne garantit pas les suivants ; ce
        n'est pas un conseil d'achat.
      </p>
    </div>
  );
}
