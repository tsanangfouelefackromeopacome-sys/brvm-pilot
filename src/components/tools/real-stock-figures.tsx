"use client";

import { Landmark } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { formatDate, formatFCFA, formatPct } from "@/lib/format";
import type { ToolStock } from "@/lib/tools/real-stock";

export type RealFigure = "close" | "dividend" | "yield";

/**
 * « Utiliser les chiffres réels d'une action » : choix d'une action cotée, affichage de ses chiffres
 * officiels (BOC) avec leur date, et bouton pour reprendre chacun dans le champ du calculateur.
 * Rien n'est rempli sans un clic : l'utilisateur garde la main sur ses hypothèses.
 */
export function RealStockFigures({
  id,
  stocks,
  uses,
  note,
  onSelect,
}: {
  id: string;
  stocks: ToolStock[];
  /** Chiffres proposés, avec le nom du champ visé et la fonction qui le remplit. */
  uses: Partial<
    Record<RealFigure, { field: string; apply: (stock: ToolStock) => void }>
  >;
  /** Précision propre au calculateur (ce que le chiffre repris suppose). */
  note?: string;
  onSelect?: (stock: ToolStock | null) => void;
}) {
  const [symbol, setSymbol] = useState("");
  const [applied, setApplied] = useState("");
  const stock = stocks.find((s) => s.symbol === symbol) ?? null;

  const select = (value: string) => {
    setSymbol(value);
    setApplied("");
    onSelect?.(stocks.find((s) => s.symbol === value) ?? null);
  };

  const rows: {
    key: RealFigure;
    label: string;
    value: string | null;
    date: string | null;
  }[] = stock
    ? [
        {
          key: "close",
          label: "Dernier cours",
          value: stock.close != null ? formatFCFA(stock.close) : null,
          date: stock.priceDate
            ? `clôture du ${formatDate(stock.priceDate)}`
            : null,
        },
        {
          key: "dividend",
          label: "Dernier dividende net",
          value:
            stock.lastDividendNet != null
              ? formatFCFA(stock.lastDividendNet, { decimals: 2 })
              : null,
          date: stock.lastDividendDate
            ? `versé le ${formatDate(stock.lastDividendDate)}`
            : null,
        },
        {
          key: "yield",
          label: "Rendement net",
          value: stock.netYield != null ? formatPct(stock.netYield) : null,
          date: stock.netYield != null ? "publié par le BOC" : null,
        },
      ]
    : [];

  return (
    <div className="space-y-3 rounded-lg border border-dashed p-3">
      <Field
        id={id}
        label="Utiliser les chiffres réels d'une action"
        optional
        hint={
          stock
            ? undefined
            : "Chiffres officiels du Bulletin Officiel de la Cote, repris dans le calculateur d'un clic."
        }
      >
        <NativeSelect
          id={id}
          value={symbol}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Choisir une action</option>
          {stocks.map((s) => (
            <option key={s.symbol} value={s.symbol}>
              {s.companyName} ({s.symbol})
            </option>
          ))}
        </NativeSelect>
      </Field>

      {stock && (
        <>
          <dl className="space-y-2 text-sm">
            {rows.map((r) => {
              const use = uses[r.key];
              return (
                <div key={r.key}>
                  <dt className="text-xs text-muted-foreground">{r.label}</dt>
                  <dd className="flex items-center justify-between gap-2">
                    <span className="tabular min-w-0 font-medium">
                      {r.value ?? (
                        <span className="font-normal text-muted-foreground">
                          Non publié
                        </span>
                      )}
                      {r.date && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          {r.date}
                        </span>
                      )}
                    </span>
                    {use && r.value && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        aria-label={`Utiliser ${r.label.toLowerCase()} de ${stock.symbol} dans « ${use.field} »`}
                        onClick={() => {
                          use.apply(stock);
                          setApplied(
                            `${r.label} de ${stock.symbol} repris dans « ${use.field} ».`,
                          );
                        }}
                      >
                        Utiliser
                      </Button>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="sr-only" aria-live="polite">
            {applied}
          </p>
          {applied && (
            <p className="text-xs text-positive" aria-hidden>
              {applied}
            </p>
          )}
          <div className="space-y-1 text-xs text-muted-foreground">
            {stock.dividendIsOld && (
              <p className="text-gold-text">
                Le dernier dividende date de plus de 18 mois : le rendement
                affiché ne reflète peut-être plus la situation actuelle.
              </p>
            )}
            {note && <p>{note}</p>}
            <p className="flex items-start gap-1">
              <Landmark className="mt-0.5 size-3 shrink-0" aria-hidden />
              <span>
                Source : Bulletin Officiel de la Cote
                {stock.isDemo ? " (donnée de démonstration)" : ""}. Un dividende
                passé ne garantit pas les suivants.{" "}
                <Link
                  href={`/marche/${stock.symbol}`}
                  className="text-gold-text underline underline-offset-2"
                >
                  Fiche {stock.symbol}
                </Link>
              </span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
