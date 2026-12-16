import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate } from "@/lib/format";
import { parseBocBonds, validateBocBonds } from "@/lib/market/boc/bonds";
import type { BocBondData, BocMarket, PdfPage } from "@/lib/market/boc/types";
import { findBondMentions, parseBondName, type BondRef } from "@/lib/market/bonds";
import { BRVM_BONDS_PAGE, parseBondsPage } from "@/lib/market/brvm-pages/bonds";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * Obligations cotées : enregistrement depuis le BOC, mise à jour depuis la page
 * « Cours obligations » de brvm.org et rattachement des avis / communiqués.
 */

type Service = SupabaseClient<Database>;

/** Résultat de la lecture des pages « Obligations » d'un bulletin (jamais bloquant pour les actions). */
export type BondsRead = { data: BocBondData; problems: string[]; complete: boolean } | { error: string };

export function readBocBonds(pages: PdfPage[], market: BocMarket): BondsRead {
  try {
    const data = parseBocBonds(pages);
    return { data, problems: validateBocBonds(data, market), complete: market.bondLines === data.bonds.length };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "erreur inconnue" };
  }
}

/** Données envoyées à la fonction SQL import_boc_bonds (noms de colonnes de la base). */
export function toBondPayload(data: BocBondData) {
  return {
    bonds: data.bonds.map((b) => {
      const n = parseBondName(b.name);
      return {
        symbol: b.symbol,
        name: b.name,
        family: b.family,
        issuer_type: b.issuerType,
        coupon_rate: n.couponRate,
        start_year: n.startYear,
        end_year: n.endYear,
        nominal_value: b.nominal,
        previous_price: b.previousPrice,
        price: b.price,
        reference_price: b.referencePrice,
        volume: b.volume,
        traded_value: b.tradedValue,
        accrued_coupon: b.accruedCoupon,
        periodicity: b.periodicity,
        next_coupon_amount: b.nextCouponAmount,
        next_coupon_date: b.nextCouponDate,
        amortization: b.amortization,
        ex_coupon: b.exCoupon,
        suspended: b.suspended,
      };
    }),
    listings: data.listings.map((l) => {
      const n = parseBondName(l.name);
      return { symbol: l.symbol, name: l.name, coupon_rate: n.couponRate, start_year: n.startYear, end_year: n.endYear, listing_date: l.listingDate };
    }),
  };
}

export interface BondImportOutcome {
  ok: boolean;
  /** Phrase ajoutée au journal d'import (commence par une espace) */
  note: string;
  newSymbols: string[];
}

const list = (symbols: string[]) => (symbols.length > 6 ? `${symbols.slice(0, 6).join(", ")}… (${symbols.length})` : symbols.join(", "));

/** Enregistre les obligations d'une séance déjà importée (cours des actions enregistrés). */
export async function importBocBonds(db: Service, sessionDate: string, read: BondsRead): Promise<BondImportOutcome> {
  const fail = async (why: string): Promise<BondImportOutcome> => {
    await db.from("market_sessions").update({ bond_status: "erreur" }).eq("session_date", sessionDate);
    return { ok: false, note: ` Obligations non importées : ${redactErrorMessage(why, 600)}`, newSymbols: [] };
  };
  if ("error" in read) return fail(read.error);
  if (read.problems.length) return fail(read.problems.join(" "));
  const payload = toBondPayload(read.data);
  const { data, error } = await db.rpc("import_boc_bonds", {
    p_session: sessionDate,
    p_bonds: payload.bonds as Json,
    p_listings: payload.listings as Json,
    p_complete: read.complete,
  });
  if (error) return fail(`enregistrement impossible (${error.message})`);
  const r = (data ?? {}) as { bonds?: number; initial?: boolean; new?: string[]; retired?: string[]; announced?: string[] };
  const fresh = r.new ?? [];
  if (r.initial || fresh.length) await linkBondNews(db).catch(() => 0);
  const note =
    ` ${r.bonds ?? 0} obligations` +
    (fresh.length ? ` ; nouvelle(s) cotation(s) : ${list(fresh)}` : "") +
    (r.retired?.length ? ` ; sortie(s) de la cote : ${list(r.retired)}` : "") +
    (r.announced?.length ? ` ; première(s) cotation(s) annoncée(s) : ${list(r.announced)}` : "") +
    ".";
  return { ok: true, note, newSymbols: fresh };
}

/**
 * Lecture de la page « Cours obligations » de brvm.org : cours affiché, coupon couru, dernier
 * coupon payé, nom complet ; une obligation tout juste cotée y apparaît avant son premier BOC.
 */
export async function syncBondsPage(
  db: Service,
  fetchText: (url: string) => Promise<string>,
): Promise<{ outcome: "importe" | "en_attente" | "erreur"; message: string; newSymbols: string[] }> {
  try {
    const page = parseBondsPage(await fetchText(BRVM_BONDS_PAGE));
    if (!page.closed) return { outcome: "en_attente", message: "Séance en cours sur brvm.org : obligations relues au prochain passage.", newSymbols: [] };
    const rows = page.bonds.map((b) => {
      const n = parseBondName(b.name);
      return {
        symbol: b.symbol,
        name: b.name,
        issue_date: b.issueDate,
        maturity_date: b.maturityDate,
        price: b.price,
        accrued_coupon: b.accruedCoupon,
        last_coupon_date: b.lastCouponDate,
        last_coupon_amount: b.lastCouponAmount,
        coupon_rate: n.couponRate,
        start_year: n.startYear,
        end_year: n.endYear,
      };
    });
    const { data, error } = await db.rpc("sync_bonds_page", { p_date: page.date, p_rows: rows as Json });
    if (error) throw new Error(`enregistrement impossible (${error.message})`);
    const r = (data ?? {}) as { updated?: number; new?: string[] };
    const fresh = r.new ?? [];
    if (fresh.length) await linkBondNews(db).catch(() => 0);
    return {
      outcome: "importe",
      message: `Obligations (page brvm.org du ${formatDate(page.date)}) : ${r.updated ?? 0} mises à jour${fresh.length ? ` ; nouvelle(s) cotation(s) : ${list(fresh)}` : ""}.`,
      newSymbols: fresh,
    };
  } catch (error) {
    const message = `Obligations (page brvm.org) : ${error instanceof Error ? redactErrorMessage(error.message, 600) : "erreur inconnue"}`;
    await db.from("data_sources").update({ status: "erreur", last_error: message.slice(0, 500) }).eq("code", "brvm_obligations");
    return { outcome: "erreur", message, newSymbols: [] };
  }
}

/**
 * Rattache aux obligations les actualités qui les citent (code ou nom et années).
 * `since` : seulement les actualités enregistrées depuis cette date ; sinon toutes.
 */
export async function linkBondNews(db: Service, opts: { since?: string } = {}): Promise<number> {
  const { data: bondRows, error } = await db.from("bonds").select("id, symbol, name");
  if (error || !bondRows?.length) return 0;
  const bonds: BondRef[] = bondRows;
  const links: { bond_id: string; news_id: string }[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    let q = db.from("news_articles").select("id, title").eq("status", "publie").order("published_at", { ascending: false }).range(from, from + 999);
    if (opts.since) q = q.gte("created_at", opts.since);
    const { data: news, error: newsError } = await q;
    if (newsError || !news?.length) break;
    for (const n of news) for (const b of findBondMentions(n.title, bonds)) links.push({ bond_id: b.id, news_id: n.id });
    if (news.length < 1000) break;
  }
  for (let i = 0; i < links.length; i += 500) {
    await db.from("bond_news").upsert(links.slice(i, i + 500), { onConflict: "bond_id,news_id", ignoreDuplicates: true });
  }
  return links.length;
}
