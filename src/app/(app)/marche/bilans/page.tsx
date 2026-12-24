import type { Metadata } from "next";
import { CalendarDays, ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { MarketTabs } from "@/components/market/market-tabs";
import { Badge } from "@/components/ui/badge";
import { capitalize, fmtPct, longDate, monthLabel, reportImagePath, type ReportData } from "@/lib/market/reports";
import { cn } from "@/lib/utils";
import { listReports } from "@/server/queries/reports";

export const metadata: Metadata = { title: "Bilans en image · Marché BRVM" };

function tone(v: number | null | undefined) {
  return v == null || v === 0 ? "text-muted-foreground" : v > 0 ? "text-positive" : "text-negative";
}

/** Bilans en image : chaque séance et chaque mois, à consulter, télécharger et partager. */
export default async function ReportsPage() {
  const [monthly, daily] = await Promise.all([listReports("mois", 12), listReports("seance", 40)]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Marché BRVM"
        title="Bilans en image"
        description="Le résumé de chaque séance et de chaque mois en une image claire : indices, hausses et baisses, échanges et faits marquants. À télécharger ou à partager."
      />
      <MarketTabs />

      {monthly.length > 0 && (
        <section aria-labelledby="bilans-mois" className="space-y-3">
          <h2 id="bilans-mois" className="flex items-center gap-2 text-base font-semibold">
            <CalendarDays className="size-4 text-gold-text" aria-hidden /> Bilans du mois
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {monthly.map((r) => {
              const d = r.data as unknown as ReportData;
              return (
                <li key={r.id}>
                  <Link href={`/marche/bilans/${r.slug}`} className="group block overflow-hidden rounded-2xl border bg-card transition-colors hover:border-gold/50">
                    {/* eslint-disable-next-line @next/next/no-img-element -- vignette générée par le serveur */}
                    <img src={reportImagePath(r)} alt="" width={1080} height={1350} loading="lazy" className="aspect-[4/5] h-auto w-full bg-black object-cover" />
                    <div className="p-3">
                      <p className="font-medium">{capitalize(monthLabel(r.slug.slice(5)))}</p>
                      <p className={cn("text-sm", tone(d.indices[0]?.changePct))}>
                        {d.indices[0] ? `${d.indices[0].name} ${fmtPct(d.indices[0].changePct)}` : `${d.up} hausses, ${d.down} baisses`}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="bilans-seances" className="space-y-3">
        <h2 id="bilans-seances" className="flex items-center gap-2 text-base font-semibold">
          <ChartNoAxesColumn className="size-4 text-gold-text" aria-hidden /> Bilans des séances
        </h2>
        {daily.length ? (
          <ul className="divide-y rounded-2xl border bg-card">
            {daily.map((r) => {
              const d = r.data as unknown as ReportData;
              const lead = d.indices[0];
              return (
                <li key={r.id}>
                  <Link href={`/marche/bilans/${r.slug}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-muted/50">
                    <span className="min-w-52 font-medium">{capitalize(longDate(r.period_end))}</span>
                    {lead && <span className={cn("text-sm tabular-nums", tone(lead.changePct))}>{`${lead.name} ${fmtPct(lead.changePct)}`}</span>}
                    <span className="text-sm text-muted-foreground">
                      {d.up} hausses · {d.down} baisses
                    </span>
                    {d.gainers[0] && <span className="text-sm text-muted-foreground">En tête : {d.gainers[0].symbol} <span className="text-positive">{fmtPct(d.gainers[0].changePct)}</span></span>}
                    {r.provisional && (
                      <Badge variant="outline" className="ml-auto">
                        Provisoire
                      </Badge>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={ChartNoAxesColumn} title="Aucun bilan pour le moment" description="Le bilan en image de chaque séance est préparé automatiquement après la clôture du marché." />
        )}
      </section>
    </div>
  );
}
