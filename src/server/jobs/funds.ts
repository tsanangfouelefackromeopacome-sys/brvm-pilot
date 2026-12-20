import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fundSlug, parseBocFunds, validateBocFunds, type FundsRead as ParsedFunds } from "@/lib/market/boc/funds";
import type { BocFund, FundPdfPage } from "@/lib/market/boc/types";
import { findFundMentions, type FundRef } from "@/lib/market/funds";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * OPCVM (FCP et SICAV) : enregistrement des valeurs liquidatives publiées en fin de BOC
 * et rattachement des actualités qui citent un fonds.
 */

type Service = SupabaseClient<Database>;

/** Résultat de la lecture des pages OPCVM d'un bulletin (jamais bloquant pour les actions). */
export type FundsRead = { data: ParsedFunds; problems: string[] } | { error: string };

export function readBocFunds(pages: FundPdfPage[], sessionDate: string | null, extractError?: string): FundsRead {
  if (extractError) return { error: `pages OPCVM illisibles (${extractError})` };
  if (!sessionDate) return { error: "date de séance inconnue" };
  try {
    const data = parseBocFunds(pages, sessionDate);
    return { data, problems: validateBocFunds(data) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "erreur inconnue" };
  }
}

/** Données envoyées à la fonction SQL import_boc_funds (noms de colonnes de la base). */
export function toFundPayload(funds: BocFund[]) {
  return funds.map((f) => ({
    name: f.name,
    name_key: f.key,
    slug: fundSlug(f.key),
    manager: f.manager,
    depositary: f.depositary,
    category: f.category,
    periodicity: f.periodicity,
    origin_value: f.originValue,
    origin_date: f.originDate,
    origin_label: f.originLabel,
    navs: [
      f.previousNav && f.previousNavDate ? { date: f.previousNavDate, nav: f.previousNav } : null,
      f.nav && f.navDate ? { date: f.navDate, nav: f.nav } : null,
    ].filter((n): n is { date: string; nav: number } => n !== null),
  }));
}

export interface FundImportOutcome {
  ok: boolean;
  /** Phrase ajoutée au journal d'import (commence par une espace) */
  note: string;
  newFunds: string[];
}

const list = (names: string[]) => (names.length > 5 ? `${names.slice(0, 5).join(", ")}… (${names.length})` : names.join(", "));

/** Enregistre les OPCVM d'une séance déjà importée (cours des actions enregistrés). */
export async function importBocFunds(db: Service, sessionDate: string, read: FundsRead): Promise<FundImportOutcome> {
  const fail = async (why: string): Promise<FundImportOutcome> => {
    await db.from("market_sessions").update({ fund_status: "erreur" }).eq("session_date", sessionDate);
    return { ok: false, note: ` OPCVM non importés : ${redactErrorMessage(why, 600)}`, newFunds: [] };
  };
  if ("error" in read) return fail(read.error);
  if (read.problems.length) return fail(read.problems.join(" "));
  const { data, error } = await db.rpc("import_boc_funds", { p_session: sessionDate, p_funds: toFundPayload(read.data.funds) as Json });
  if (error) return fail(`enregistrement impossible (${error.message})`);
  const r = (data ?? {}) as { funds?: number; initial?: boolean; new?: string[]; retired?: string[] };
  const fresh = r.new ?? [];
  if (r.initial || fresh.length) await linkFundNews(db).catch(() => 0);
  const note =
    ` ${r.funds ?? 0} OPCVM` +
    (fresh.length ? ` ; nouveau(x) fonds : ${list(fresh)}` : "") +
    (r.retired?.length ? ` ; absent(s) du bulletin : ${list(r.retired)}` : "") +
    (read.data.warnings.length ? ` (${read.data.warnings.length} ligne(s) du bulletin corrigée(s) ou incomplète(s))` : "") +
    ".";
  return { ok: true, note, newFunds: fresh };
}

/**
 * Rattache aux OPCVM les actualités qui les citent (nom complet dans le titre ou le résumé).
 * `since` : seulement les actualités enregistrées depuis cette date ; sinon toutes.
 */
export async function linkFundNews(db: Service, opts: { since?: string } = {}): Promise<number> {
  const { data: fundRows, error } = await db.from("funds").select("id, name");
  if (error || !fundRows?.length) return 0;
  const funds: FundRef[] = fundRows;
  const links: { fund_id: string; news_id: string }[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    let q = db.from("news_articles").select("id, title, summary").eq("status", "publie").order("published_at", { ascending: false }).range(from, from + 999);
    if (opts.since) q = q.gte("created_at", opts.since);
    const { data: news, error: newsError } = await q;
    if (newsError || !news?.length) break;
    for (const n of news) for (const f of findFundMentions(`${n.title} ${n.summary ?? ""}`, funds)) links.push({ fund_id: f.id, news_id: n.id });
    if (news.length < 1000) break;
  }
  for (let i = 0; i < links.length; i += 500) {
    await db.from("fund_news").upsert(links.slice(i, i + 500), { onConflict: "fund_id,news_id", ignoreDuplicates: true });
  }
  return links.length;
}
