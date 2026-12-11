"use client";

import Link from "next/link";
import { Trend } from "@/components/common/trend";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCompactFCFA, formatFCFA } from "@/lib/format";

interface Row {
  symbol: string;
  name: string;
  close: number | null;
  changePct: number | null;
  tradedValue: number | null;
}

function List({ rows, mode }: { rows: Row[]; mode: "change" | "value" }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">Aucune donnée disponible.</p>;
  return (
    <ul className="divide-y">
      {rows.map((r) => (
        <li key={r.symbol}>
          <Link href={`/marche/${r.symbol}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-gold-text">
            <span className="min-w-0">
              <span className="font-medium">{r.symbol}</span>
              <span className="ml-2 truncate text-xs text-muted-foreground">{r.name}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="tabular text-xs text-muted-foreground">
                {mode === "value" ? formatCompactFCFA(r.tradedValue) : formatFCFA(r.close)}
              </span>
              <Trend value={r.changePct} className="w-20 justify-end text-xs" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MarketMovers({ gainers, losers, mostTraded }: { gainers: Row[]; losers: Row[]; mostTraded: Row[] }) {
  return (
    <Tabs defaultValue="hausses">
      <TabsList className="mb-2 w-full">
        <TabsTrigger value="hausses">Hausses</TabsTrigger>
        <TabsTrigger value="baisses">Baisses</TabsTrigger>
        <TabsTrigger value="echanges">Plus échangées</TabsTrigger>
      </TabsList>
      <TabsContent value="hausses"><List rows={gainers} mode="change" /></TabsContent>
      <TabsContent value="baisses"><List rows={losers} mode="change" /></TabsContent>
      <TabsContent value="echanges"><List rows={mostTraded} mode="value" /></TabsContent>
    </Tabs>
  );
}
