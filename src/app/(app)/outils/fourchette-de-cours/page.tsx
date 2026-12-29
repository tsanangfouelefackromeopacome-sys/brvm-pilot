import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { DemoDataNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { FormulaNote } from "@/components/tools/number-field";
import { PriceLimitsTable } from "@/components/tools/price-limits-table";
import { ToolShell } from "@/components/tools/tool-shell";
import { formatDate } from "@/lib/format";
import { priceLimits, referenceAdjustment, type ReferenceEvent } from "@/lib/tools/price-limits";
import { nextSessionDay } from "@/lib/market/brvm-calendar";
import { getUpcomingReferenceEvents } from "@/server/queries/dividends";
import { closingSource } from "@/lib/market/session-source";
import { getLatestMarketSession, getLatestQuotes, getMarketSourceStatus } from "@/server/queries/market";

export const metadata: Metadata = { title: "Fourchette de fluctuation" };

export default async function PriceLimitsPage() {
  const [quotes, source, session] = await Promise.all([getLatestQuotes(), getMarketSourceStatus(), getLatestMarketSession()]);
  const isDemo = quotes.some((q) => q.isDemo);
  const lastDate = quotes.reduce<string | null>((max, q) => (q.priceDate && (!max || q.priceDate > max) ? q.priceDate : max), null);
  // Détachements et fractionnements à venir : ce jour-là, la BRVM ajuste le cours de référence
  const events = lastDate ? await getUpcomingReferenceEvents(lastDate) : new Map<string, ReferenceEvent[]>();
  const rows = quotes
    .map((q) => ({
      symbol: q.symbol,
      companyName: q.companyName,
      sector: q.sector,
      suspended: q.suspended,
      limits: q.close != null ? priceLimits(q.close) : null,
      adjustment: q.priceDate ? referenceAdjustment(q.priceDate, nextSessionDay(q.priceDate), events.get(q.securityId) ?? []) : null,
    }))
    .sort((a, b) => a.companyName.localeCompare(b.companyName, "fr"));

  return (
    <ToolShell slug="fourchette-de-cours">
      {isDemo && <DemoDataNotice lastSyncAt={source?.lastSyncAt ?? null} />}
      {rows.length === 0 ? (
        <EmptyState icon={AlertTriangle} title="Aucun cours disponible" description="Les cours officiels n'ont pas encore été importés." />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Cours minimum et maximum possibles à la séance qui suit celle du <strong className="text-foreground">{formatDate(lastDate)}</strong>, calculés à partir du dernier
            cours de clôture {isDemo ? "de démonstration (fictif)" : closingSource(Boolean(session?.provisional && session.sessionDate === lastDate))}.
          </p>
          <PriceLimitsTable rows={rows} />
        </>
      )}
      <FormulaNote>
        <p>
          À la BRVM, le cours d&apos;une action ne peut pas s&apos;écarter de plus de <strong>7,5 %</strong> de son cours de référence au cours d&apos;une séance. Le cours de
          référence de la séance suivante est le dernier cours de clôture publié.
        </p>
        <p>
          <strong>Minimum = référence × 0,925</strong> et <strong>maximum = référence × 1,075</strong>, arrondis vers l&apos;intérieur au pas de cotation : 5 FCFA pour les
          actions cotées au-dessus de 1 000 FCFA, 1 FCFA pour celles cotées sous 100 FCFA. Exemple : pour 4 500 FCFA, la fourchette va de 4 165 à 4 835 FCFA.
        </p>
        <p>
          Ces bornes ont été vérifiées sur l&apos;ensemble des séances importées : aucune variation n&apos;a dépassé 7,5 %. Des règles particulières peuvent s&apos;appliquer
          (détachement d&apos;un dividende, qui abaisse le cours de référence, suspension, première cotation ou décision de la BRVM) : en cas de doute, renseignez-vous auprès de
          votre SGI.
        </p>
      </FormulaNote>
    </ToolShell>
  );
}
