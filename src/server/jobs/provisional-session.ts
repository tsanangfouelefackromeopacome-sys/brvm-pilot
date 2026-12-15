import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/format";
import { PROVISIONAL_SOURCE_URL } from "@/lib/market/session-source";
import { BRVM_PAGES, PagesFormatError, readTradingDay, type BrvmPage } from "@/lib/market/brvm-pages/parse";
import type { Database, Json } from "@/lib/supabase/database.types";

type Service = SupabaseClient<Database>;

export interface ProvisionalResult {
  outcome: "importe" | "a_jour" | "en_attente" | "format_inconnu" | "erreur";
  message: string;
  sessionDate?: string;
}

/** Noms des indices repris (création seulement s'ils n'existent pas encore en base). */
const INDEX_NAMES: Record<string, string> = {
  BRVM_COMPOSITE: "BRVM Composite",
  BRVM_30: "BRVM 30",
  BRVM_PRESTIGE: "BRVM Prestige",
  BRVM_PRINCIPAL: "BRVM Principal",
  BRVM_COMPOSITE_TR: "BRVM Composite Total Return",
};

function nextBusinessDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

/**
 * Cours provisoires de la séance, lus sur les pages publiques « Journée de cotation » de brvm.org,
 * quand le Bulletin Officiel de la Cote n'est pas encore publié. Le BOC les remplace dès sa sortie.
 *
 * Garde-fous (au moindre doute, rien n'est écrit) :
 *  - jamais pendant la séance (8 h - 16 h GMT en semaine) et seulement si la page indique « Séance fermée » ;
 *  - la séance précédente doit être en base : la date retenue est le jour ouvré qui la suit, et elle doit
 *    être la séance attendue (sinon jour férié ou bulletin manquant : on attend le BOC) ;
 *  - les quatre pages doivent concorder entre elles (volumes, cours, capitalisations, totaux) ;
 *  - chaque variation affichée doit correspondre au cours précédent enregistré, et chaque indice
 *    doit repartir de sa dernière valeur enregistrée : cela prouve que les pages montrent bien la séance suivante.
 * Ne sont repris que les chiffres identiques à ceux du BOC (vérifié sur la séance du 15 décembre 2026) :
 * ni le PER ni la variation depuis janvier (différents sur brvm.org), complétés par le BOC.
 */
export async function importProvisionalSession(
  db: Service,
  opts: { now: Date; expected: string; fetchText: (url: string) => Promise<string>; pause: () => Promise<void> },
): Promise<ProvisionalResult> {
  const { now, expected } = opts;
  const weekday = now.getUTCDay() !== 0 && now.getUTCDay() !== 6;
  if (weekday && now.getUTCHours() >= 8 && now.getUTCHours() < 16) {
    return { outcome: "en_attente", message: "Séance en cours ou tout juste terminée : cours provisoires lus après 16 h (GMT)." };
  }

  const { data: last } = await db.from("market_sessions").select("session_date").order("session_date", { ascending: false }).limit(1).maybeSingle();
  if (!last) return { outcome: "en_attente", message: "Aucun bulletin de référence en base : cours provisoires non lus." };
  if (last.session_date >= expected) return { outcome: "a_jour", message: `Séance du ${formatDate(expected)} déjà en base.` };
  const sessionDate = nextBusinessDay(last.session_date);
  if (sessionDate !== expected) {
    return {
      outcome: "en_attente",
      message: `Cours provisoires non lus : la dernière séance en base (${formatDate(last.session_date)}) n'est pas la veille de la séance attendue (${formatDate(expected)}). Jour férié ou bulletin manquant : en attente du BOC.`,
    };
  }

  // Quatre pages, 10 s d'intervalle (robots.txt de brvm.org)
  const pages = {} as Record<BrvmPage, string>;
  try {
    for (const key of Object.keys(BRVM_PAGES) as BrvmPage[]) {
      await opts.pause();
      pages[key] = await opts.fetchText(BRVM_PAGES[key]);
    }
  } catch (error) {
    return { outcome: "erreur", message: `Pages « Journée de cotation » injoignables : ${error instanceof Error ? error.message : "erreur inconnue"}` };
  }

  let read: ReturnType<typeof readTradingDay>;
  try {
    read = readTradingDay(pages);
  } catch (error) {
    if (error instanceof PagesFormatError) return { outcome: "format_inconnu", message: `Pages « Journée de cotation » non reconnues : ${error.message}` };
    throw error;
  }
  if (!read.day) return { outcome: "format_inconnu", message: `Pages « Journée de cotation » refusées : ${read.problems.join(" ")}` };
  const day = read.day;
  if (day.header.date < expected) {
    return { outcome: "en_attente", message: `Les pages de brvm.org datent du ${formatDate(day.header.date)} : séance du ${formatDate(expected)} pas encore affichée.` };
  }

  // Cours et indices de la séance précédente (en base) : point de départ des variations affichées
  const { data: prevRows } = await db
    .from("market_prices")
    .select("close, last_dividend_net, last_dividend_date, suspended, securities!inner(symbol)")
    .eq("price_date", last.session_date)
    .eq("is_demo", false);
  const prev = new Map((prevRows ?? []).map((r) => [(r.securities as unknown as { symbol: string }).symbol, r]));
  const { data: prevIndexRows } = await db
    .from("market_index_values")
    .select("value, market_indices!inner(code)")
    .eq("value_date", last.session_date)
    .eq("is_demo", false);
  const prevIndex = new Map((prevIndexRows ?? []).map((r) => [(r.market_indices as unknown as { code: string }).code, Number(r.value)]));

  const mismatches: string[] = [];
  for (const q of day.quotes) {
    const p = prev.get(q.symbol);
    if (!p || p.close === null) {
      mismatches.push(`${q.symbol} (absent de la séance précédente)`);
      continue;
    }
    const computed = ((q.close - Number(p.close)) / Number(p.close)) * 100;
    if (Math.abs(computed - q.changePct) > 0.06) mismatches.push(`${q.symbol} (${q.changePct} % affiché, ${computed.toFixed(2)} % depuis le cours enregistré)`);
  }
  if (prev.size !== day.quotes.length) mismatches.push(`${prev.size} sociétés en base contre ${day.quotes.length} sur brvm.org`);
  for (const i of day.indices) {
    const p = prevIndex.get(i.code);
    if (p !== undefined && Math.abs(p - i.previous) > 0.005) mismatches.push(`indice ${i.code} (départ ${i.previous} au lieu de ${p})`);
  }
  if (!prevIndex.has("BRVM_COMPOSITE")) mismatches.push("BRVM Composite de la séance précédente absent");
  if (mismatches.length) {
    return {
      outcome: "en_attente",
      message: `Les pages de brvm.org ne s'enchaînent pas avec la séance du ${formatDate(last.session_date)} : ${mismatches.slice(0, 6).join(", ")}${mismatches.length > 6 ? "…" : ""}. En attente du BOC.`,
    };
  }

  const quotes = day.quotes.map((q) => {
    const p = prev.get(q.symbol)!;
    const dividend = p.last_dividend_net === null ? null : Number(p.last_dividend_net);
    return {
      symbol: q.symbol,
      company_name: q.name,
      sector: null,
      country: null,
      open: q.open,
      close: q.close,
      previous_close: Number(p.close),
      change_pct: q.changePct,
      volume: q.volume,
      traded_value: q.tradedValue,
      ytd_change_pct: null,
      reference_price: null,
      per: null,
      // Formule du BOC (dividende net ÷ cours, 2 décimales), identique sur les 43 sociétés concernées le 15/12/2026
      net_yield: dividend !== null && q.close > 0 ? Math.round((dividend / q.close) * 10000) / 100 : null,
      last_dividend_net: dividend,
      last_dividend_date: p.last_dividend_date,
      suspended: q.volume === 0 ? Boolean(p.suspended) : false,
    };
  });
  const session = {
    session_date: sessionDate,
    boc_number: null,
    source_url: PROVISIONAL_SOURCE_URL,
    capitalisation: day.market.capitalisation,
    capitalisation_change_pct: day.market.capitalisationChangePct,
    volume: day.market.volume,
    traded_value: day.market.tradedValue,
    traded_count: null,
    up_count: null,
    down_count: null,
    flat_count: null,
    bond_capitalisation: null,
    bond_volume: null,
    bond_traded_value: null,
    market_per: null,
    market_net_yield: null,
    listed_count: day.market.companies,
    sgi_count: null,
  };
  const indices = day.indices.map((i) => ({
    code: i.code,
    name: INDEX_NAMES[i.code] ?? i.code,
    value: i.value,
    change_pct: i.changePct,
    ytd_change_pct: null,
  }));
  const { data, error } = await db.rpc("import_boc_session", {
    p_session: session as Json,
    p_quotes: quotes as Json,
    p_indices: indices as Json,
    p_purge_demo: false,
  });
  if (error) return { outcome: "erreur", message: `Enregistrement des cours provisoires impossible : ${error.message}` };
  const r = data as { prices?: number } | null;
  return {
    outcome: "importe",
    sessionDate,
    message: `Cours provisoires (pages « Journée de cotation » de brvm.org) — Séance du ${formatDate(sessionDate)} : ${r?.prices ?? quotes.length} cours, ${indices.length} indices. Remplacés par le BOC dès sa publication.`,
  };
}
