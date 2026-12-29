import type { Metadata } from "next";
import { GitCompareArrows } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import {
  StockCompare,
  type CompareStock,
} from "@/components/tools/stock-compare";
import { ToolShell } from "@/components/tools/tool-shell";
import { adjustPricesForSplits } from "@/lib/finance/splits";
import { liquidity } from "@/lib/market/compare";
import { shiftDays, yearStats } from "@/lib/market/history";
import { OLD_DIVIDEND_DAYS } from "@/lib/tools/real-stock";
import { getStockSplits } from "@/server/queries/dividends";
import {
  getLatestQuotes,
  getMarketSourceStatus,
  getRecentTrading,
  pricesSince,
} from "@/server/queries/market";

export const metadata: Metadata = { title: "Comparer des actions" };

const MAX = 3;
const days = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [quotes, source] = await Promise.all([
    getLatestQuotes(),
    getMarketSourceStatus(),
  ]);
  const isDemo = quotes.some((q) => q.isDemo);
  const raw = Array.isArray(sp.titres)
    ? sp.titres.join(",")
    : (sp.titres ?? "");
  const wanted = [
    ...new Set(
      raw
        .toUpperCase()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const chosen = wanted
    .map((s) => quotes.find((q) => q.symbol === s))
    .filter((q): q is NonNullable<typeof q> => Boolean(q))
    .slice(0, MAX);
  const lastDate = quotes.reduce<string | null>(
    (max, q) =>
      q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max,
    null,
  );

  let stocks: CompareStock[] = [];
  if (chosen.length && lastDate) {
    const ids = chosen.map((q) => q.securityId);
    const [rows, splits, trading] = await Promise.all([
      pricesSince(ids, shiftDays(lastDate, -760)),
      getStockSplits(),
      getRecentTrading(ids),
    ]);
    stocks = chosen.map((q) => {
      const history = adjustPricesForSplits(
        rows
          .filter((r) => r.security_id === q.securityId)
          .map((r) => ({ date: r.price_date, close: Number(r.close) })),
        splits.get(q.securityId) ?? [],
        lastDate,
      ).map((p) => ({ date: p.date, close: Math.round(p.close * 100) / 100 }));
      return {
        symbol: q.symbol,
        companyName: q.companyName,
        sector: q.sector,
        priceDate: q.priceDate,
        close: q.close,
        changePct: q.changePct,
        ytdChangePct: q.ytdChangePct,
        per: q.per,
        netYield: q.netYield,
        lastDividendNet: q.lastDividendNet,
        lastDividendDate: q.lastDividendDate,
        dividendIsOld: Boolean(
          q.lastDividendDate &&
          days(q.lastDividendDate, lastDate) > OLD_DIVIDEND_DAYS,
        ),
        suspended: q.suspended,
        year: yearStats(history),
        liquidity: liquidity(trading.get(q.securityId) ?? []),
        history,
      };
    });
  }

  return (
    <ToolShell slug="comparer-des-actions">
      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {quotes.length === 0 ? (
        <EmptyState
          icon={GitCompareArrows}
          title="Aucun cours disponible"
          description="Les cours officiels n'ont pas encore été importés."
        />
      ) : (
        <StockCompare
          max={MAX}
          isDemo={isDemo}
          options={quotes
            .map((q) => ({ symbol: q.symbol, companyName: q.companyName }))
            .sort((a, b) => a.companyName.localeCompare(b.companyName, "fr"))}
          stocks={stocks}
        />
      )}
    </ToolShell>
  );
}
