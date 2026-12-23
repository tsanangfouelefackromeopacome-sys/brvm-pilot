"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatFCFA, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CalendarRow {
  id: string;
  symbol: string;
  companyName: string;
  fiscalYear: number;
  /** Dividende brut par action, si connu */
  gross: number | null;
  /** Dividende net par action (publié par la BRVM), si connu */
  net: number | null;
  /** Taux d'IRVM (%) */
  rate: number | null;
  /** Montant annoncé dans une autre monnaie */
  amountNote: string | null;
  exDate: string | null;
  paymentDate: string | null;
  status: "estime" | "annonce" | "verse";
  statusLabel: string;
  sourceType: "source_verifiee" | "saisie_manuelle" | "demo";
  sourceLabel: string;
  sourceUrl: string | null;
  yieldPct: number | null;
  /** Fractionnement survenu depuis : montant par action actuelle et opération */
  split: { perCurrentShare: number; label: string } | null;
  held: boolean;
}

function Table({ rows }: { rows: CalendarRow[] }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted-foreground">Aucun dividende pour ce filtre.</p>;
  return (
    <div className="relative -mx-1 overflow-x-auto">
      <table className="w-full min-w-[780px] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="px-1 py-2 text-left font-medium">Société</th>
            <th className="px-1 py-2 text-left font-medium">Exercice</th>
            <th className="px-1 py-2 text-right font-medium">Net / action</th>
            <th className="px-1 py-2 text-right font-medium">Brut / action</th>
            <th className="px-1 py-2 text-right font-medium">Rendement net*</th>
            <th className="px-1 py-2 text-left font-medium">Détachement</th>
            <th className="px-1 py-2 text-left font-medium">Paiement</th>
            <th className="px-1 py-2 text-left font-medium">Statut</th>
            <th className="px-1 py-2 text-left font-medium">Source</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id} className={cn(r.held && "bg-gold-soft/30")}>
              <td className="px-1 py-2.5">
                <Link href={`/marche/${r.symbol}`} className="font-semibold hover:text-gold-text">
                  {r.symbol}
                </Link>
                {r.held && <span className="ml-2 rounded bg-gold-soft px-1.5 py-0.5 text-[10px] font-medium text-gold-text">Détenu</span>}
                <span className="block max-w-[200px] truncate text-xs text-muted-foreground">{r.companyName}</span>
              </td>
              <td className="px-1 py-2.5">{r.fiscalYear}</td>
              <td className="tabular px-1 py-2.5 text-right font-medium">
                {r.net !== null ? formatFCFA(r.net, { decimals: 2 }) : r.amountNote ? <span className="text-xs font-normal text-muted-foreground">{r.amountNote}</span> : "—"}
              </td>
              <td className="tabular px-1 py-2.5 text-right">
                {r.gross !== null ? formatFCFA(r.gross, { decimals: 2 }) : "—"}
                {r.rate !== null && <span className="block text-[11px] text-muted-foreground">IRVM {formatPct(r.rate)}</span>}
              </td>
              <td className="tabular px-1 py-2.5 text-right">
                {formatPct(r.yieldPct)}
                {r.split && (
                  <span className="block text-[11px] text-muted-foreground" title={`Fractionnement ${r.split.label} : montant ramené à l'action actuelle pour le rendement`}>
                    soit {formatFCFA(r.split.perCurrentShare, { decimals: 2 })} / action actuelle
                  </span>
                )}
              </td>
              <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(r.exDate)}</td>
              <td className="px-1 py-2.5 whitespace-nowrap text-muted-foreground">{formatDate(r.paymentDate)}</td>
              <td className="px-1 py-2.5 text-xs">{r.statusLabel}</td>
              <td className="px-1 py-2.5 text-xs">
                {r.sourceUrl ? (
                  <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold-text hover:underline">
                    {r.sourceLabel} <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <span className={r.sourceType === "demo" ? "text-gold-text" : "text-muted-foreground"}>{r.sourceLabel}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MarketDividendCalendar({ upcoming, past }: { upcoming: CalendarRow[]; past: CalendarRow[] }) {
  const [q, setQ] = useState("");
  const [onlyHeld, setOnlyHeld] = useState(false);
  const filter = useMemo(
    () => (rows: CalendarRow[]) => {
      const s = q.trim().toLowerCase();
      return rows.filter((r) => (!onlyHeld || r.held) && (!s || r.symbol.toLowerCase().includes(s) || r.companyName.toLowerCase().includes(s)));
    },
    [q, onlyHeld],
  );
  return (
    <Tabs defaultValue="avenir">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabsList>
          <TabsTrigger value="avenir">À venir ({upcoming.length})</TabsTrigger>
          <TabsTrigger value="historique">Historique ({past.length})</TabsTrigger>
        </TabsList>
        <div className="flex gap-2">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer (ex. SNTS)" aria-label="Filtrer les dividendes" className="h-9 sm:w-52" />
          <button
            type="button"
            aria-pressed={onlyHeld}
            onClick={() => setOnlyHeld((v) => !v)}
            className={cn("h-9 shrink-0 rounded-lg border px-3 text-sm", onlyHeld ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted")}
          >
            Mes titres
          </button>
        </div>
      </div>
      <TabsContent value="avenir" className="mt-4">
        <Table rows={filter(upcoming)} />
      </TabsContent>
      <TabsContent value="historique" className="mt-4">
        <Table rows={filter(past)} />
      </TabsContent>
      <p className="mt-3 text-xs text-muted-foreground">* Rendement net = dividende net par action ÷ dernier cours connu × 100 (brut si le net est inconnu). Net = après IRVM, tel que publié dans l&apos;avis de la BRVM. Un dividende passé ne garantit pas les dividendes futurs.</p>
    </Tabs>
  );
}
