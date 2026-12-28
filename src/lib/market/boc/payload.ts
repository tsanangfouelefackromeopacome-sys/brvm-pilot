/**
 * Données d'un Bulletin Officiel de la Cote prêtes à enregistrer (noms de colonnes de la base).
 * Partagé par l'import quotidien et par la reprise de l'historique (scripts/boc-historique.mts).
 */
import { countryFromSymbol, displayNameFromBoc, sectorFromCode, slugify } from "./reference";
import type { BocData } from "./types";

export const INDEX_META: Record<string, { position: number; description: string }> = {
  BRVM_COMPOSITE: { position: 1, description: "Indice de l'ensemble des actions cotées à la BRVM." },
  BRVM_30: { position: 2, description: "Indice des 30 actions les plus liquides de la BRVM." },
  BRVM_PRESTIGE: { position: 3, description: "Indice des sociétés du compartiment Prestige de la BRVM." },
  BRVM_PRINCIPAL: { position: 4, description: "Indice des sociétés du compartiment Principal (base 100 au 2 janvier 2023)." },
  BRVM_COMPOSITE_TR: { position: 5, description: "BRVM Composite dividendes réinvestis (base 100 au 2 janvier 2025)." },
};

/** Données envoyées à la fonction SQL import_boc_session (noms de colonnes de la base). */
export function toImportPayload(boc: BocData, sourceUrl: string) {
  const m = boc.market;
  return {
    session: {
      session_date: boc.sessionDate,
      boc_number: boc.number,
      source_url: sourceUrl,
      capitalisation: m.capitalisation,
      capitalisation_change_pct: m.capitalisationChangePct,
      volume: m.volume,
      traded_value: m.tradedValue,
      traded_count: m.tradedCount,
      up_count: m.upCount,
      down_count: m.downCount,
      flat_count: m.flatCount,
      bond_capitalisation: m.bondCapitalisation,
      bond_volume: m.bondVolume,
      bond_traded_value: m.bondTradedValue,
      market_per: m.per,
      market_net_yield: m.netYield,
      listed_count: m.listedCount,
      sgi_count: m.sgiCount,
    },
    quotes: boc.quotes.map((q) => {
      const companyName = displayNameFromBoc(q.name || q.symbol);
      return {
        symbol: q.symbol,
        company_name: companyName,
        slug: slugify(companyName) || q.symbol.toLowerCase(),
        sector: sectorFromCode(q.sectorCode),
        country: countryFromSymbol(q.symbol),
        open: q.open,
        // Titre suspendu ou non échangé : le cours de référence officiel sert de cours
        close: q.close ?? q.referencePrice,
        previous_close: q.previousClose,
        change_pct: q.changePct,
        volume: q.volume,
        traded_value: q.tradedValue,
        ytd_change_pct: q.ytdChangePct,
        reference_price: q.referencePrice,
        per: q.per,
        net_yield: q.netYield,
        last_dividend_net: q.lastDividendNet,
        last_dividend_date: q.lastDividendDate,
        suspended: q.suspended,
      };
    }),
    indices: boc.indices.map((i) => ({
      code: i.code,
      name: i.name,
      value: i.value,
      change_pct: i.changePct,
      ytd_change_pct: i.ytdChangePct,
      position: INDEX_META[i.code]?.position ?? (i.code.startsWith("BRVM_") ? 10 : 50),
      description: INDEX_META[i.code]?.description ?? "Indice sectoriel BRVM (base 100 au 2 janvier 2025).",
    })),
  };
}
