import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DocumentReadError, documentReaderAvailable, extractFromDocuments } from "@/lib/ai/documents";
import { DIVIDEND_NOTICE_INSTRUCTIONS, dividendNoticeSchema, interpretNotice } from "@/lib/market/brvm-pages/dividend-notice";
import { BRVM_DIVIDENDS_PATH, latestPerIssuerYear, parseDividendsPage, type PageDividend } from "@/lib/market/brvm-pages/dividends";
import { BRVM_SPLITS_PATH, dedupeSplits, parseSplitsPage, type PageSplit } from "@/lib/market/brvm-pages/splits";
import { BRVM_CRAWL_DELAY_MS, BRVM_ORIGIN } from "@/lib/news/official/brvm";
import { matchCompany, type CompanyRef } from "@/lib/news/official/companies";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";

/**
 * Collecte des dividendes publiés par la BRVM (page « Paiement de dividendes » de brvm.org).
 *  1. Chaque passage relit la première page (annonces les plus récentes).
 *  2. L'historique est repris progressivement, une page de plus par passage (curseur dans data_sources.sync_state).
 *  3. Les avis officiels (PDF scannés) sont lus par l'IA, les plus récents d'abord, pour obtenir
 *     le brut, le net et le taux d'IRVM : le tableau de brvm.org ne dit pas toujours si son
 *     montant est brut ou net.
 *  4. Une fois par jour, la page « Fractionnement » : un dividende versé avant un fractionnement
 *     est ramené à l'action actuelle pour le rendement (ex. Sonatel, 10 pour 1 le 26/10/2026).
 * Respect de brvm.org : une requête à la fois, 10 s d'écart au moins (robots.txt : Crawl-delay 10).
 */

type Service = SupabaseClient<Database>;

export const DIVIDENDS_SOURCE = "brvm_dividendes";
const USER_AGENT = "BRVM-PILOT/1.0 (application educative ; lecture des publications officielles)";
const PAGE_URL = `${BRVM_ORIGIN}${BRVM_DIVIDENDS_PATH}`;
const NOTICE_PREFIX = `${BRVM_ORIGIN}/sites/default/files/`;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 6 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12_000;
const AI_TIMEOUT_MS = 22_000;
/** Durée maximale d'un passage (fonction limitée à 120 s) */
const TIME_BUDGET_MS = 112_000;

interface SyncState {
  /** Prochaine page d'historique à lire (1 = deuxième page) */
  nextPage?: number;
  lastPage?: number;
  /** Historique entièrement lu */
  historyDone?: boolean;
  /** Dernière lecture de la page « Fractionnement » (AAAA-MM-JJ) */
  splitsCheckedOn?: string;
}

export interface DividendsSyncResult {
  pages: number[];
  rows: number;
  added: number;
  updated: number;
  unmatched: string[];
  notices: { read: number; enriched: number; skipped: number; error?: string };
  /** Fractionnements ajoutés (lecture quotidienne) ; null si la page n'a pas été relue */
  splitsAdded: number | null;
  splitsError?: string;
  historyDone: boolean;
  error?: string;
}

class FetchError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readLimited(res: Response, max: number) {
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new FetchError("Réponse trop volumineuse.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** brvm.org : une requête à la fois, 10 s d'écart au moins. */
export function brvmClient() {
  let last = 0;
  const waitFor = () => Math.max(0, last ? last + BRVM_CRAWL_DELAY_MS - Date.now() : 0);
  const get = async (url: string, accept: string, max: number) => {
    const wait = waitFor();
    if (wait > 0) await sleep(wait);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: accept },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new FetchError(`brvm.org a répondu HTTP ${res.status}.`);
      return { body: await readLimited(res, max), type: res.headers.get("content-type") ?? "" };
    } finally {
      last = Date.now();
    }
  };
  return { waitFor, get };
}

async function loadCompanies(db: Service) {
  const { data, error } = await db.from("companies").select("id, name, securities(id, symbol)");
  if (error) throw new Error(`sociétés : ${error.message}`);
  const refs: CompanyRef[] = (data ?? []).map((c) => ({ id: c.id, name: c.name, symbols: (c.securities ?? []).map((s) => s.symbol) }));
  const securityByCompany = new Map((data ?? []).map((c) => [c.id, c.securities?.[0]?.id ?? null]));
  return { refs, securityByCompany };
}

const frDate = (iso: string) => iso.split("-").reverse().join("/");

/**
 * Enregistre les fractionnements lus sur brvm.org. Deux avis à quelques semaines d'écart pour la
 * même opération (valeur théorique puis fractionnement) ne comptent qu'une fois.
 */
export async function upsertSplits(db: Service, rows: PageSplit[]) {
  const { refs, securityByCompany } = await loadCompanies(db);
  const found = dedupeSplits(rows)
    .map((r) => {
      const company = matchCompany(r.issuer, refs);
      return { r, securityId: company ? securityByCompany.get(company.id) ?? null : null };
    })
    .filter((x): x is { r: PageSplit; securityId: string } => Boolean(x.securityId));
  if (!found.length) return 0;
  const { data: existing, error } = await db
    .from("stock_splits")
    .select("security_id, split_date, new_shares, old_shares")
    .in("security_id", [...new Set(found.map((f) => f.securityId))]);
  if (error) throw new Error(`fractionnements : ${error.message}`);
  const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 60 * 86_400_000;
  const fresh = found.filter(
    ({ r, securityId }) =>
      !(existing ?? []).some((e) => e.security_id === securityId && e.new_shares === r.newShares && e.old_shares === r.oldShares && near(e.split_date, r.date)),
  );
  if (!fresh.length) return 0;
  const { error: insertError } = await db.from("stock_splits").upsert(
    fresh.map(({ r, securityId }) => ({
      security_id: securityId,
      split_date: r.date,
      new_shares: r.newShares,
      old_shares: r.oldShares,
      parity: r.parity,
      issuer_label: r.issuer.slice(0, 160),
      source_url: r.noticeUrl ?? `${BRVM_ORIGIN}${BRVM_SPLITS_PATH}`,
    })),
    { onConflict: "security_id,split_date", ignoreDuplicates: true },
  );
  if (insertError) throw new Error(`fractionnements : ${insertError.message}`);
  return fresh.length;
}

function sourceLabel(r: PageDividend) {
  if (r.noticeNumber && r.noticeDate) return `Avis BRVM n° ${r.noticeNumber} du ${frDate(r.noticeDate)}${r.corrective ? " (rectificatif)" : ""}`;
  if (r.noticeNumber) return `Avis BRVM n° ${r.noticeNumber}${r.corrective ? " (rectificatif)" : ""}`;
  return "brvm.org — Paiement de dividendes";
}

/**
 * Enregistre les lignes lues sur brvm.org (une par société et par exercice, l'avis le plus
 * récent l'emporte). Une saisie manuelle de l'administrateur n'est jamais écrasée.
 */
export async function upsertPageDividends(db: Service, rows: PageDividend[], today: string) {
  const { refs, securityByCompany } = await loadCompanies(db);
  const unmatched = new Set<string>();
  const wanted = new Map<string, { r: PageDividend; securityId: string }>();
  for (const r of latestPerIssuerYear(rows)) {
    const company = matchCompany(r.issuer, refs);
    const securityId = company ? securityByCompany.get(company.id) : null;
    if (!securityId) {
      unmatched.add(r.issuer);
      continue;
    }
    const key = `${securityId}|${r.fiscalYear}`;
    const cur = wanted.get(key);
    // Deux libellés pour la même société (ex. « ECOBANK TG » avant et après renommage) : le plus récent
    if (!cur || (r.noticeDate ?? r.paymentDate) > (cur.r.noticeDate ?? cur.r.paymentDate)) wanted.set(key, { r, securityId });
  }
  if (!wanted.size) return { added: 0, updated: 0, unmatched: [...unmatched] };

  const securityIds = [...new Set([...wanted.values()].map((w) => w.securityId))];
  const { data: existing, error } = await db
    .from("dividends")
    .select("id, security_id, fiscal_year, source_type, source_url, amount_per_share, net_amount_per_share, amount_note, ex_date, status, payment_date, notice_date, issuer_label")
    .in("security_id", securityIds);
  if (error) throw new Error(`dividendes : ${error.message}`);
  const byKey = new Map((existing ?? []).map((d) => [`${d.security_id}|${d.fiscal_year}`, d]));

  let added = 0;
  let updated = 0;
  for (const [key, { r, securityId }] of wanted) {
    const cur = byKey.get(key);
    if (cur?.source_type === "saisie_manuelle") continue;
    const sourceUrl = r.noticeUrl ?? PAGE_URL;
    const status = r.paymentDate <= today ? "verse" : "annonce";
    const amountNote = r.netAmount === null ? r.amountLabel : null;
    const pageFields = {
      payment_date: r.paymentDate,
      status,
      source_type: "source_verifiee",
      source_label: sourceLabel(r),
      source_url: sourceUrl,
      notice_date: r.noticeDate,
      issuer_label: r.issuer.slice(0, 160),
    } as const;
    if (!cur) {
      const { error: e } = await db.from("dividends").insert({
        security_id: securityId,
        fiscal_year: r.fiscalYear,
        ...pageFields,
        ex_date: r.exDate,
        net_amount_per_share: r.netAmount,
        amount_note: amountNote,
      });
      if (e) throw new Error(`dividendes (${r.issuer} ${r.fiscalYear}) : ${e.message}`);
      added++;
      continue;
    }
    const sameNotice = cur.source_type === "source_verifiee" && cur.source_url === sourceUrl;
    const sameAmount =
      r.netAmount === null
        ? cur.amount_note === amountNote
        : [cur.net_amount_per_share, cur.amount_per_share].some((v) => v !== null && Math.abs(Number(v) - r.netAmount!) < 0.00005);
    if (sameNotice && sameAmount) {
      // Même avis : seules les informations de date et le statut peuvent évoluer
      const exDate = r.exDate ?? cur.ex_date;
      if (cur.status === status && cur.payment_date === r.paymentDate && cur.ex_date === exDate && cur.notice_date === r.noticeDate && cur.issuer_label === pageFields.issuer_label) continue;
      const { error: e } = await db.from("dividends").update({ ...pageFields, ex_date: exDate }).eq("id", cur.id);
      if (e) throw new Error(`dividendes (${r.issuer} ${r.fiscalYear}) : ${e.message}`);
      updated++;
      continue;
    }
    // Nouvel avis (rectificatif) ou nouveau montant : on repart du tableau et l'avis sera relu
    const { error: e } = await db
      .from("dividends")
      .update({
        ...pageFields,
        ex_date: r.exDate,
        amount_per_share: null,
        net_amount_per_share: r.netAmount,
        withholding_rate: null,
        amount_note: amountNote,
        record_date: null,
        notice_checked_at: null,
      })
      .eq("id", cur.id);
    if (e) throw new Error(`dividendes (${r.issuer} ${r.fiscalYear}) : ${e.message}`);
    updated++;
  }
  return { added, updated, unmatched: [...unmatched] };
}

/** Lit un avis officiel par l'IA et complète la ligne (brut, net, IRVM, fermeture des registres). */
async function enrichFromNotice(
  db: Service,
  row: { id: string; fiscal_year: number; net_amount_per_share: number | null; ex_date: string | null; payment_date: string | null },
  pdf: Buffer,
) {
  const { data } = await extractFromDocuments({
    documents: [{ data: pdf.toString("base64"), mediaType: "application/pdf" }],
    instructions: DIVIDEND_NOTICE_INSTRUCTIONS,
    schema: dividendNoticeSchema,
    maxTokens: 3000,
    timeoutMs: AI_TIMEOUT_MS,
    // Pas de second essai dans le passage : l'avis sera relu au passage suivant
    maxRetries: 0,
  });
  const pageAmount = row.net_amount_per_share === null ? null : Number(row.net_amount_per_share);
  const amounts = interpretNotice(data, { fiscalYear: row.fiscal_year, pageAmount });
  const checked = { notice_checked_at: new Date().toISOString() };
  if (!amounts) {
    await db.from("dividends").update(checked).eq("id", row.id);
    return false;
  }
  const exDate = row.ex_date ?? (amounts.exDate && (!row.payment_date || amounts.exDate <= row.payment_date) ? amounts.exDate : null);
  const { error } = await db
    .from("dividends")
    .update({
      ...checked,
      amount_per_share: amounts.gross,
      net_amount_per_share: amounts.net,
      withholding_rate: amounts.rate,
      record_date: amounts.recordDate,
      ex_date: exDate,
      // Contre-valeur FCFA trouvée dans l'avis : la mention en devise n'est plus nécessaire
      ...(amounts.fromForeignCurrency ? { amount_note: null } : {}),
    })
    .eq("id", row.id);
  if (error) throw new Error(`avis : ${error.message}`);
  return true;
}

export async function syncBrvmDividends(db: Service, today: string, opts: { budgetMs?: number } = {}): Promise<DividendsSyncResult> {
  const started = Date.now();
  const budget = opts.budgetMs ?? TIME_BUDGET_MS;
  const elapsed = () => Date.now() - started;
  const result: DividendsSyncResult = {
    pages: [],
    rows: 0,
    added: 0,
    updated: 0,
    unmatched: [],
    notices: { read: 0, enriched: 0, skipped: 0 },
    splitsAdded: null,
    historyDone: false,
  };

  const { data: source } = await db.from("data_sources").select("id, is_enabled, sync_state").eq("code", DIVIDENDS_SOURCE).maybeSingle();
  if (!source) return { ...result, error: "Source « brvm_dividendes » absente (migration non appliquée)." };
  if (!source.is_enabled) return { ...result, error: "Collecte suspendue par l'administrateur." };
  const state: SyncState = (source.sync_state && typeof source.sync_state === "object" && !Array.isArray(source.sync_state) ? source.sync_state : {}) as SyncState;
  result.historyDone = Boolean(state.historyDone);

  const client = brvmClient();
  const pageUrl = (n: number) => (n === 0 ? PAGE_URL : `${PAGE_URL}?page=${n}`);
  const canFetch = (extraMs: number) => elapsed() + client.waitFor() + FETCH_TIMEOUT_MS + extraMs <= budget;
  let error: string | null = null;

  try {
    // 1. Annonces récentes, puis une page d'historique si le temps le permet
    const first = parseDividendsPage((await client.get(pageUrl(0), "text/html", MAX_HTML_BYTES)).body.toString("utf8"));
    result.pages.push(0);
    const rows = [...first.rows];
    state.lastPage = first.lastPage;
    if (!state.historyDone && canFetch(AI_TIMEOUT_MS)) {
      const n = Math.max(1, state.nextPage ?? 1);
      if (n > first.lastPage) {
        state.historyDone = true;
      } else {
        const page = parseDividendsPage((await client.get(pageUrl(n), "text/html", MAX_HTML_BYTES)).body.toString("utf8"));
        result.pages.push(n);
        rows.push(...page.rows);
        state.nextPage = n + 1;
        if (n + 1 > first.lastPage) state.historyDone = true;
      }
    }
    result.rows = rows.length;
    result.historyDone = Boolean(state.historyDone);
    const saved = await upsertPageDividends(db, rows, today);
    result.added = saved.added;
    result.updated = saved.updated;
    result.unmatched = saved.unmatched;
  } catch (e) {
    error = e instanceof Error ? redactErrorMessage(e.message) : "Lecture impossible.";
  }

  // État enregistré dès maintenant : un passage interrompu pendant la lecture des avis ne perd rien
  const saveState = () =>
    db
      .from("data_sources")
      .update({
        status: error ? "erreur" : "ok",
        last_error: error,
        sync_state: { ...state } as { [key: string]: Json },
        ...(error ? {} : { last_sync_at: new Date().toISOString() }),
      })
      .eq("id", source.id);
  await saveState();

  // Fractionnements : une lecture par jour suffit (opérations rares, annoncées des semaines à l'avance)
  if (!error && state.splitsCheckedOn !== today && canFetch(0)) {
    try {
      const page = parseSplitsPage((await client.get(`${BRVM_ORIGIN}${BRVM_SPLITS_PATH}`, "text/html", MAX_HTML_BYTES)).body.toString("utf8"));
      result.splitsAdded = await upsertSplits(db, page.rows);
      state.splitsCheckedOn = today;
    } catch (e) {
      // Sans gravité pour les dividendes : nouvel essai au passage suivant
      result.splitsError = e instanceof Error ? redactErrorMessage(e.message) : "Lecture impossible.";
    }
  }

  // 2. Avis officiels : les plus récents d'abord. Téléchargements espacés de 10 s ; la lecture par l'IA
  //    d'un avis se fait pendant l'attente avant le téléchargement suivant.
  if (!error && documentReaderAvailable()) {
    const { data: pending } = await db
      .from("dividends")
      .select("id, fiscal_year, net_amount_per_share, ex_date, payment_date, source_url")
      .eq("source_type", "source_verifiee")
      .is("notice_checked_at", null)
      .like("source_url", `${NOTICE_PREFIX}%`)
      .order("payment_date", { ascending: false, nullsFirst: false })
      .limit(6);
    const reads: Promise<void>[] = [];
    for (const row of pending ?? []) {
      if (!canFetch(AI_TIMEOUT_MS)) break;
      let pdf: Buffer;
      try {
        const res = await client.get(row.source_url!, "application/pdf", MAX_PDF_BYTES);
        if (!res.type.includes("pdf") || res.body.subarray(0, 5).toString() !== "%PDF-") {
          result.notices.skipped++;
          await db.from("dividends").update({ notice_checked_at: new Date().toISOString() }).eq("id", row.id);
          continue;
        }
        pdf = res.body;
      } catch (e) {
        result.notices.error = e instanceof Error ? redactErrorMessage(e.message) : "Avis illisible.";
        break;
      }
      result.notices.read++;
      reads.push(
        enrichFromNotice(db, row, pdf)
          .then((ok) => {
            if (ok) result.notices.enriched++;
            else result.notices.skipped++;
          })
          .catch(async (e) => {
            // Service d'IA momentanément indisponible : l'avis sera relu au prochain passage
            if (e instanceof DocumentReadError && (e.code === "refus" || e.code === "illisible")) {
              result.notices.skipped++;
              await db.from("dividends").update({ notice_checked_at: new Date().toISOString() }).eq("id", row.id);
            } else {
              result.notices.error = e instanceof Error ? redactErrorMessage(e.message) : "Lecture de l'avis impossible.";
            }
          }),
      );
    }
    await Promise.all(reads);
  }

  await saveState();
  return error ? { ...result, error } : result;
}
