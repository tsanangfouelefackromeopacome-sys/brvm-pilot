import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAiProvider } from "@/lib/ai/provider";
import { DAILY_AI_SYSTEM_PROMPT, dailyFacts, dailySourceLine, parseDailyAiText } from "@/lib/market/daily-ai-text";
import {
  MONTHLY_AI_SYSTEM_PROMPT,
  buildDailyReport,
  buildMonthlyReport,
  dailySlug,
  dailySummary,
  monthBounds,
  monthLabel,
  monthlyFacts,
  monthlyFallbackSummary,
  monthlySlug,
  parseMonthlyAiText,
  pickHighlights,
  previousMonth,
  reportImagePath,
  reportNotificationBody,
  reportPath,
  reportTitle,
  type DailyInput,
  type MonthlyInput,
  type MonthlyReportData,
  type NewsCandidate,
  type ReportData,
  type DailyReportData,
} from "@/lib/market/reports";
import type { Database, Json } from "@/lib/supabase/database.types";
import { deliverPush } from "@/server/push";
import { insertInChunks, recipients, subscriptionsOf } from "./notifications";

type Service = SupabaseClient<Database>;
type ReportRow = Database["public"]["Tables"]["market_reports"]["Row"];

const PAGE = 1000;

/** Nom de la société d'un titre (jointure securities → companies). */
function securityName(s: { symbol: string; companies: { name: string } | { name: string }[] | null } | null) {
  const c = Array.isArray(s?.companies) ? s?.companies[0] : s?.companies;
  return c?.name ?? s?.symbol ?? "";
}

/** Cours réels (hors démonstration) des actions entre deux dates, toutes les pages. */
async function pricesBetween(db: Service, from: string, to: string) {
  const out: { security_id: string; symbol: string; name: string; price_date: string; close: number | null; previous_close: number | null; change_pct: number | null; volume: number | null; traded_value: number | null }[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await db
      .from("market_prices")
      .select("security_id, price_date, close, previous_close, change_pct, volume, traded_value, securities!inner(symbol, security_type, companies(name))")
      .eq("is_demo", false)
      .eq("securities.security_type", "action")
      .gte("price_date", from)
      .lte("price_date", to)
      .order("price_date")
      .order("security_id")
      .range(start, start + PAGE - 1);
    if (error) throw new Error(`cours : ${error.message}`);
    for (const r of data ?? []) {
      const sec = r.securities as unknown as { symbol: string; companies: { name: string } | null };
      out.push({
        security_id: r.security_id,
        symbol: sec.symbol,
        name: securityName(sec),
        price_date: r.price_date,
        close: r.close,
        previous_close: r.previous_close,
        change_pct: r.change_pct,
        volume: r.volume,
        traded_value: r.traded_value,
      });
    }
    if (!data || data.length < PAGE) break;
  }
  return out;
}

async function indexRows(db: Service) {
  const { data, error } = await db.from("market_indices").select("id, code, name, position").order("position");
  if (error) throw new Error(`indices : ${error.message}`);
  return data ?? [];
}

/** Valeurs réelles des indices sur une période (pour la séance et la précédente). */
async function indexValues(db: Service, from: string, to: string) {
  const { data, error } = await db
    .from("market_index_values")
    .select("index_id, value_date, value, change_pct")
    .eq("is_demo", false)
    .gte("value_date", from)
    .lte("value_date", to)
    .order("value_date");
  if (error) throw new Error(`valeurs des indices : ${error.message}`);
  return data ?? [];
}

function shiftDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Bilan d'une séance                                                   */
/* ------------------------------------------------------------------ */

export async function loadDailyInput(db: Service, date: string): Promise<DailyInput> {
  const [{ data: session, error }, prices, indices, values] = await Promise.all([
    db
      .from("market_sessions")
      .select("boc_number, capitalisation, capitalisation_change_pct, volume, traded_value, traded_count, up_count, down_count, flat_count, listed_count")
      .eq("session_date", date)
      .maybeSingle(),
    pricesBetween(db, date, date),
    indexRows(db),
    indexValues(db, shiftDays(date, -15), date),
  ]);
  if (error) throw new Error(`séance : ${error.message}`);
  const idx: DailyInput["indices"] = [];
  for (const i of indices) {
    const series = values.filter((v) => v.index_id === i.id);
    const today = series.find((v) => v.value_date === date);
    if (!today) continue;
    const previous = [...series].reverse().find((v) => v.value_date < date);
    idx.push({ code: i.code, name: i.name, position: i.position, value: Number(today.value), change_pct: today.change_pct, previous: previous ? Number(previous.value) : null });
  }
  return {
    date,
    session: session ?? null,
    prices: prices.map((p) => ({ symbol: p.symbol, name: p.name, close: p.close, change_pct: p.change_pct, volume: p.volume, traded_value: p.traded_value })),
    indices: idx,
  };
}

/** Comparaison de deux contenus JSON sans tenir compte de l'ordre des clés (jsonb les réordonne). */
function sameJson(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])])) : v;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/**
 * Texte d'une séance : rédigé par l'IA à partir des seuls chiffres du bilan, contrôlé
 * (chiffres, valeurs, sens des variations, décomptes) ; sinon le résumé type, sans IA.
 */
async function dailyText(data: DailyReportData): Promise<{ summary: string; aiGenerated: boolean }> {
  const fallback = { summary: dailySummary(data), aiGenerated: false };
  const ai = getAiProvider();
  if (!ai || !data.indices.length) return fallback;
  const facts = dailyFacts(data);
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await ai.complete({
        system: DAILY_AI_SYSTEM_PROMPT,
        messages: [{ role: "user", content: feedback ? `${facts}\n\nTa réponse précédente a été refusée (${feedback}). Corrige-la en respectant strictement les règles.` : facts }],
        maxTokens: 3000,
        effort: "low",
      });
      if (result.refused || result.truncated) {
        feedback = result.refused ? "demande déclinée" : "réponse tronquée";
        continue;
      }
      const parsed = parseDailyAiText(result.text, data, facts);
      if ("error" in parsed) {
        feedback = parsed.error;
        continue;
      }
      return { summary: `${parsed.summary}\n\n${dailySourceLine(data)}`, aiGenerated: true };
    } catch (error) {
      feedback = error instanceof Error ? error.message : "erreur du service d'IA";
      break;
    }
  }
  console.warn("[bilan de séance] texte type utilisé :", feedback);
  return fallback;
}

/**
 * Crée ou met à jour le bilan d'une séance (chiffres provisoires puis officiels du BOC).
 * Un texte corrigé par l'administration est conservé ; seuls les chiffres sont actualisés.
 * Le texte n'est réécrit que si les chiffres ont changé (pas d'appel à l'IA inutile), ou à la demande.
 */
export async function refreshDailyReport(db: Service, date: string, opts: { rewrite?: boolean } = {}): Promise<ReportRow | null> {
  const data = buildDailyReport(await loadDailyInput(db, date));
  if (!data) return null;
  const slug = dailySlug(date);
  const { data: existing } = await db.from("market_reports").select("id, edited_by, data").eq("slug", slug).maybeSingle();
  const unchanged = existing && sameJson(existing.data, data);
  let text: { title?: string; summary?: string; ai_generated?: boolean } = {};
  if (!existing?.edited_by && (!unchanged || opts.rewrite)) {
    const t = await dailyText(data);
    text = { title: reportTitle(data), summary: t.summary, ai_generated: t.aiGenerated };
  }
  const fields = { data: data as unknown as NonNullable<Json>, provisional: data.provisional, ...text };
  const query = existing
    ? db.from("market_reports").update(fields).eq("id", existing.id)
    : db.from("market_reports").insert({ kind: "seance" as const, slug, period_start: date, period_end: date, title: reportTitle(data), summary: text.summary ?? dailySummary(data), ...fields });
  const { data: row, error } = await query.select("*").single();
  if (error) throw new Error(`bilan de la séance : ${error.message}`);
  return row;
}

/**
 * Bilans des séances récentes qui manquent encore (ou restés provisoires alors que le BOC
 * est arrivé). Aucune notification : sert au rattrapage et à l'historique.
 */
export async function ensureRecentDailyReports(db: Service, today: string, days = 45) {
  const from = shiftDays(today, -days);
  const [{ data: sessions, error }, { data: reports }] = await Promise.all([
    db.from("market_sessions").select("session_date, boc_number").gte("session_date", from).lte("session_date", today).order("session_date"),
    db.from("market_reports").select("slug, provisional").eq("kind", "seance").gte("period_end", from),
  ]);
  if (error) throw new Error(`séances : ${error.message}`);
  const known = new Map((reports ?? []).map((r) => [r.slug, r.provisional]));
  const done: string[] = [];
  for (const s of sessions ?? []) {
    const state = known.get(dailySlug(s.session_date));
    if (state === false || (state === true && !s.boc_number)) continue;
    if (await refreshDailyReport(db, s.session_date)) done.push(s.session_date);
  }
  return { created_or_updated: done.length, dates: done };
}

/* ------------------------------------------------------------------ */
/* Bilan du mois                                                        */
/* ------------------------------------------------------------------ */

async function newsCandidates(db: Service, month: string): Promise<NewsCandidate[]> {
  const { start, end } = monthBounds(month);
  const { data, error } = await db
    .from("news_articles")
    .select("id, title, issuer, doc_type, published_at")
    .eq("status", "publie")
    .eq("is_demo", false)
    .gte("published_at", `${start}T00:00:00Z`)
    .lte("published_at", `${end}T23:59:59Z`)
    .order("published_at", { ascending: false })
    .limit(80);
  if (error) throw new Error(`actualités : ${error.message}`);
  return (data ?? []).map((n) => ({ id: n.id, date: n.published_at.slice(0, 10), title: n.title.replace(/\s+/g, " ").trim(), issuer: n.issuer, docType: n.doc_type }));
}

export async function loadMonthlyInput(db: Service, month: string): Promise<{ input: MonthlyInput; referenceDate: string | null }> {
  const { start, end } = monthBounds(month);
  const [{ data: sessions, error }, { data: before }, prices] = await Promise.all([
    db.from("market_sessions").select("session_date, boc_number, traded_value, volume, capitalisation").gte("session_date", start).lte("session_date", end).order("session_date"),
    db.from("market_sessions").select("session_date, capitalisation").lt("session_date", start).order("session_date", { ascending: false }).limit(1).maybeSingle(),
    pricesBetween(db, start, end),
  ]);
  if (error) throw new Error(`séances du mois : ${error.message}`);
  const realDates = new Set(prices.map((p) => p.price_date));
  const monthSessions = (sessions ?? []).filter((s) => realDates.has(s.session_date));
  const referenceDate = before?.session_date ?? null;
  const lastSession = monthSessions.at(-1)?.session_date ?? end;

  const [refPrices, { data: splits }, indices, values] = await Promise.all([
    referenceDate ? pricesBetween(db, referenceDate, referenceDate) : Promise.resolve([]),
    db.from("stock_splits").select("security_id, split_date, new_shares, old_shares").gte("split_date", referenceDate ?? start).lte("split_date", end),
    indexRows(db),
    indexValues(db, referenceDate ?? start, lastSession),
  ]);
  const referenceCloses: MonthlyInput["referenceCloses"] = {};
  for (const p of refPrices) if (p.close !== null) referenceCloses[p.security_id] = { close: Number(p.close), date: p.price_date };

  return {
    referenceDate,
    input: {
      month,
      sessions: monthSessions,
      previousCapitalisation: before?.capitalisation ?? null,
      prices: prices.map((p) => ({ security_id: p.security_id, symbol: p.symbol, name: p.name, price_date: p.price_date, close: p.close, previous_close: p.previous_close, volume: p.volume, traded_value: p.traded_value })),
      referenceCloses,
      splits: (splits ?? []).map((s) => ({ security_id: s.security_id, split_date: s.split_date, new_shares: Number(s.new_shares), old_shares: Number(s.old_shares) })),
      indices: indices.map((i) => {
        const series = values.filter((v) => v.index_id === i.id);
        const endValue = [...series].reverse().find((v) => v.value_date >= start && v.value_date <= lastSession);
        const ref = referenceDate ? series.find((v) => v.value_date === referenceDate) : undefined;
        return { code: i.code, name: i.name, position: i.position, endValue: endValue ? Number(endValue.value) : null, referenceValue: ref ? Number(ref.value) : null };
      }),
      news: [],
    },
  };
}

/** Texte du mois : rédigé par l'IA à partir des seules données fournies et contrôlé ; sinon texte type. */
async function monthlyText(data: MonthlyReportData, candidates: NewsCandidate[]) {
  const ai = getAiProvider();
  if (ai && candidates.length + data.gainers.length > 0) {
    const shortlist = candidates.slice(0, 40);
    const facts = monthlyFacts(data, shortlist);
    let feedback = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await ai.complete({
          system: MONTHLY_AI_SYSTEM_PROMPT,
          messages: [{ role: "user", content: feedback ? `${facts}\n\nTa réponse précédente a été refusée (${feedback}). Corrige-la en respectant strictement les règles.` : facts }],
          maxTokens: 6000,
          effort: "medium",
        });
        if (result.refused || result.truncated) {
          feedback = result.refused ? "demande déclinée" : "réponse tronquée";
          continue;
        }
        const parsed = parseMonthlyAiText(result.text, facts, shortlist);
        if ("error" in parsed) {
          feedback = parsed.error;
          continue;
        }
        return { ...parsed, aiGenerated: true, note: null as string | null };
      } catch (error) {
        feedback = error instanceof Error ? error.message : "erreur du service d'IA";
        break;
      }
    }
    const highlights = pickHighlights(candidates);
    return { title: reportTitle(data), summary: monthlyFallbackSummary({ ...data, news: highlights }), highlights, aiGenerated: false, note: `texte type (IA : ${feedback})` };
  }
  const highlights = pickHighlights(candidates);
  return { title: reportTitle(data), summary: monthlyFallbackSummary({ ...data, news: highlights }), highlights, aiGenerated: false, note: ai ? null : "texte type (IA non configurée)" };
}

export async function notifyReport(db: Service, report: ReportRow, data: ReportData, title: string) {
  const ids = await recipients(db, "bilan_du_soir");
  const link = reportPath(report.slug);
  const body = reportNotificationBody(data);
  await insertInChunks(db, ids.map((user_id) => ({ user_id, kind: "bilan_seance" as const, title, body, link })));
  const push = await deliverPush(await subscriptionsOf(db, ids), { title, body, url: link, tag: `bilan-${report.slug}`, image: reportImagePath(report) });
  if (push.gone.length) await db.from("push_subscriptions").delete().in("id", push.gone);
  await db.from("market_reports").update({ notified_at: new Date().toISOString() }).eq("id", report.id);
  return { sent: ids.length, push: { sent: push.sent, failed: push.failed } };
}

/**
 * Bilan du mois écoulé, à partir du 3 du mois suivant : dès que le BOC de la dernière séance
 * est importé, et au plus tard le 5 avec les chiffres disponibles. Une seule fois par mois
 * (sauf régénération demandée par l'administration), avec notification aux membres.
 */
export async function generateMonthlyReport(db: Service, today: string, opts: { force?: boolean; month?: string; notify?: boolean } = {}) {
  const month = opts.month ?? previousMonth(today);
  const day = Number(today.slice(8, 10));
  if (!opts.force && !opts.month && day < 3) return { skipped: "le bilan du mois est préparé à partir du 3" };
  const slug = monthlySlug(month);
  const { start, end } = monthBounds(month);
  const { data: existing } = await db.from("market_reports").select("id, edited_by, notified_at, provisional").eq("slug", slug).maybeSingle();
  if (existing && !opts.force) {
    if (!existing.provisional || existing.edited_by) return { skipped: "bilan du mois déjà publié" };
    // Publié avec la dernière séance provisoire : mis à jour (sans nouvelle notification) dès que son BOC arrive
    const { data: last } = await db.from("market_sessions").select("boc_number").gte("session_date", start).lte("session_date", end).order("session_date", { ascending: false }).limit(1).maybeSingle();
    if (!last?.boc_number) return { skipped: "bilan du mois publié, BOC de la dernière séance attendu" };
  }

  const { input, referenceDate } = await loadMonthlyInput(db, month);
  if (!input.sessions.length) return { skipped: "aucune séance réelle ce mois-là" };
  if (!referenceDate || !Object.keys(input.referenceCloses).length) return { skipped: "pas de cours de référence pour le mois précédent" };
  const lastOfficial = Boolean(input.sessions.at(-1)?.boc_number);
  if (!opts.force && !lastOfficial && day < 5) return { skipped: "en attente du BOC de la dernière séance du mois" };

  const data = buildMonthlyReport(input);
  if (!data) return { skipped: "chiffres du mois incomplets" };
  const text = await monthlyText(data, await newsCandidates(db, month));
  data.news = text.highlights;
  const fields = {
    data: data as unknown as NonNullable<Json>,
    provisional: data.provisional,
    title: text.title,
    summary: text.summary,
    ai_generated: text.aiGenerated,
    edited_by: null,
  };
  const query = existing
    ? db.from("market_reports").update(fields).eq("id", existing.id)
    : db.from("market_reports").insert({ kind: "mois" as const, slug, period_start: start, period_end: end, ...fields });
  const { data: report, error } = await query.select("*").single();
  if (error) throw new Error(`bilan du mois : ${error.message}`);

  const notify = opts.notify ?? !existing?.notified_at;
  const notified = notify && report.status === "publie" ? await notifyReport(db, report, data, `Bilan du mois de ${monthLabel(month)}`) : null;
  return { month, slug, ai: text.aiGenerated, note: text.note, notified };
}
