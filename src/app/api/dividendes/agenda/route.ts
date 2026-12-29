import { buildIcs, type IcsEvent } from "@/lib/finance/ics";
import { sharesAsOf } from "@/lib/finance/splits";
import { formatDate, formatFCFA, formatNumber, todayISO } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import {
  getDividendAnnouncements,
  getStockSplits,
  type DividendAnnouncement,
} from "@/server/queries/dividends";
import { getPortfolioOverview, toTrades } from "@/server/queries/portfolio";

export const runtime = "nodejs";

const amountLabel = (d: DividendAnnouncement) =>
  d.amounts.net !== null
    ? `${formatFCFA(d.amounts.net, { decimals: 2 })} net par action`
    : d.amounts.gross !== null
      ? `${formatFCFA(d.amounts.gross, { decimals: 2 })} brut par action`
      : (d.amountNote ?? "montant non publié");

/**
 * Agenda des dividendes à venir (fichier .ics) : détachement et paiement de chaque dividende
 * annoncé. ?portee=mes-titres : seulement les titres détenus (portefeuille de l'utilisateur connecté).
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Connexion requise.", { status: 401 });

  const mine = new URL(request.url).searchParams.get("portee") === "mes-titres";
  const today = todayISO();
  const splits = await getStockSplits();
  const [announcements, overview] = await Promise.all([
    getDividendAnnouncements(splits),
    mine ? getPortfolioOverview() : null,
  ]);
  const trades = overview ? toTrades(overview.transactions) : [];

  const events: IcsEvent[] = [];
  for (const d of announcements) {
    if ((d.exDate ?? "") < today && (d.paymentDate ?? "") < today) continue;
    if (d.sourceType === "demo") continue;
    // Actions ouvrant droit au dividende : détenues la veille du détachement (comme la page Dividendes)
    const list = splits.get(d.securityId) ?? [];
    const shares = mine
      ? d.exDate && d.exDate <= today
        ? sharesAsOf(trades, d.securityId, list, d.exDate, d.exDate)
        : sharesAsOf(trades, d.securityId, list, d.exDate ?? today)
      : 0;
    if (mine && shares <= 0) continue;
    const amount = amountLabel(d);
    const estimate =
      d.status === "estime" ? " (estimation, non confirmée)" : "";
    const income =
      mine && d.amounts.net !== null
        ? `\nVous détenez ${formatNumber(shares)} action${shares > 1 ? "s" : ""} : environ ${formatFCFA(Math.floor(shares) * d.amounts.net)} nets.`
        : "";
    const common = `${d.companyName}, exercice ${d.fiscalYear}${estimate}.${income}\nSource : ${d.sourceLabel || "BRVM"}.`;
    const url = siteUrl(`/marche/${d.symbol}`);
    if (d.exDate && d.exDate >= today) {
      events.push({
        uid: `${d.id}-detachement@brvmpilot.com`,
        date: d.exDate,
        summary: `Détachement du dividende ${d.symbol} (${amount})`,
        description: `${common}\nPour recevoir ce dividende, il faut détenir l'action à la clôture de la séance qui précède cette date.${d.paymentDate ? ` Paiement prévu le ${formatDate(d.paymentDate)}.` : ""}`,
        url,
      });
    }
    if (d.paymentDate && d.paymentDate >= today) {
      events.push({
        uid: `${d.id}-paiement@brvmpilot.com`,
        date: d.paymentDate,
        summary: `Paiement du dividende ${d.symbol} (${amount})`,
        description: common,
        url,
      });
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date));

  const body = buildIcs(
    events,
    mine
      ? "Dividendes de mes titres (BRVM PILOT)"
      : "Dividendes BRVM (BRVM PILOT)",
  );
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${mine ? "dividendes-mes-titres" : "dividendes-brvm"}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
