import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BRVM_ORIGIN } from "@/lib/news/official/brvm";
import {
  BRVM_REPORT_ISSUER_PATH,
  BRVM_REPORTS_PATH,
  parseIssuerReports,
  parseReportIssuers,
  REPORT_ISSUERS,
  type IssuerReport,
} from "@/lib/news/official/brvm-reports";
import type { CompanyRef } from "@/lib/news/official/companies";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import { brvmClient } from "./dividends-sync";
import { notifyFollowers } from "./official-news";

type Service = SupabaseClient<Database>;
type NewsInsert = Database["public"]["Tables"]["news_articles"]["Insert"];

export const REPORTS_SOURCE = "brvm_rapports";
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12_000;
/** Pages anciennes lues au plus par émetteur lors de la première visite */
const MAX_BACKFILL_PAGES = 6;
/** Un document publié depuis moins de 14 jours apparaît aussi dans les actualités */
const NEWS_WITHIN_DAYS = 14;

interface ReportsState {
  /** Prochain émetteur à relire (page la plus récente) */
  cursor?: number;
  /** Pages anciennes restant à lire (« slug:page ») */
  backfill?: string[];
  /** Émetteurs déjà visités (historique programmé) */
  seen?: string[];
  /** Dernière lecture de la liste des émetteurs (AAAA-MM-JJ) */
  listCheckedOn?: string;
  /** Émetteurs de brvm.org sans correspondance (obligations, fonds, nouvelles sociétés…) */
  unmapped?: string[];
}

export interface CompanyReportsResult {
  pages: string[];
  found: number;
  added: number;
  retyped: number;
  undated: number;
  misfiled: number;
  news: number;
  notified: number;
  unmapped: string[];
  error?: string;
}

const shift = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

function newsSummary(r: IssuerReport, company: string) {
  const [y, m, d] = (r.date ?? "").split("-");
  return `Document publié par ${company} sur le site officiel de la BRVM le ${d}/${m}/${y}. Ouvrez le document original (PDF) pour le lire en entier.`;
}

/**
 * Un passage : relit la page la plus récente de quelques émetteurs (à tour de rôle) et quelques
 * pages anciennes (historique), en respectant 10 s entre deux pages. Les documents sont ajoutés
 * aux publications de la société ; ceux des 14 derniers jours aussi aux actualités (avec
 * notification des membres qui détiennent ou suivent la société).
 */
export async function collectCompanyReports(
  db: Service,
  today: string,
  opts: { budgetMs: number },
): Promise<CompanyReportsResult> {
  const started = Date.now();
  const result: CompanyReportsResult = {
    pages: [],
    found: 0,
    added: 0,
    retyped: 0,
    undated: 0,
    misfiled: 0,
    news: 0,
    notified: 0,
    unmapped: [],
  };
  const { data: source } = await db
    .from("data_sources")
    .select("id, is_enabled, sync_state")
    .eq("code", REPORTS_SOURCE)
    .maybeSingle();
  if (!source)
    return {
      ...result,
      error: "Source « brvm_rapports » absente (migration non appliquée).",
    };
  if (!source.is_enabled)
    return { ...result, error: "Collecte suspendue par l'administrateur." };
  const state: ReportsState = (
    source.sync_state &&
    typeof source.sync_state === "object" &&
    !Array.isArray(source.sync_state)
      ? source.sync_state
      : {}
  ) as ReportsState;

  const { data: secs, error: secError } = await db
    .from("securities")
    .select("symbol, company_id, companies(id, name)");
  if (secError) return { ...result, error: `sociétés : ${secError.message}` };
  const bySymbol = new Map(
    (secs ?? [])
      .filter((s) => s.companies)
      .map((s) => [s.symbol, { id: s.company_id, name: s.companies!.name }]),
  );

  const client = brvmClient();
  const canFetch = () =>
    Date.now() - started + client.waitFor() + FETCH_TIMEOUT_MS <= opts.budgetMs;
  const read = async (path: string) =>
    (
      await client.get(`${BRVM_ORIGIN}${path}`, "text/html", MAX_HTML_BYTES)
    ).body.toString("utf8");
  const fresh: NewsInsert[] = [];
  const freshCompanies: CompanyRef[] = [];
  let error: string | null = null;

  const save = async (slug: string, reports: IssuerReport[]) => {
    const symbol = REPORT_ISSUERS[slug];
    const company = symbol ? bySymbol.get(symbol) : undefined;
    if (!company) return;
    const dated = reports.filter((r) => r.date);
    result.undated += reports.length - dated.length;
    result.found += dated.length;
    if (!dated.length) return;
    const rows = dated.map((r) => ({
      company_id: company.id,
      title: r.title,
      publication_type: r.type,
      published_on: r.date!,
      url: r.url,
      is_demo: false,
    }));
    const { data: inserted, error: e } = await db
      .from("company_publications")
      .upsert(rows, { onConflict: "url", ignoreDuplicates: true })
      .select("url");
    if (e) throw new Error(`publications : ${e.message}`);
    const insertedUrls = new Set((inserted ?? []).map((r) => r.url));
    result.added += insertedUrls.size;

    // Document déjà connu par les communiqués : type précisé (états financiers, rapport annuel, rapport d'activité)
    const precise = dated.filter(
      (r) => r.type !== "autre" && !insertedUrls.has(r.url),
    );
    if (precise.length) {
      const { data: known } = await db
        .from("company_publications")
        .select("id, url, publication_type")
        .in(
          "url",
          precise.map((r) => r.url),
        );
      for (const k of known ?? []) {
        const r = precise.find((x) => x.url === k.url);
        if (
          !r ||
          k.publication_type === r.type ||
          k.publication_type === "dividende" ||
          k.publication_type === "avis_assemblee"
        )
          continue;
        const { error: ue } = await db
          .from("company_publications")
          .update({ publication_type: r.type })
          .eq("id", k.id);
        if (!ue) result.retyped++;
      }
    }

    const since = shift(today, -NEWS_WITHIN_DAYS);
    const recent = dated.filter(
      (r) => insertedUrls.has(r.url) && r.date! >= since && r.date! <= today,
    );
    if (recent.length) {
      const news: NewsInsert[] = recent.map((r) => ({
        category:
          r.type === "autre" ? "societes_cotees" : "resultats_financiers",
        title: r.title,
        source_name: "BRVM (brvm.org)",
        original_url: r.url,
        document_url: r.url,
        summary: newsSummary(r, company.name),
        issuer: company.name.slice(0, 120),
        company_id: company.id,
        doc_type: "rapport_societe",
        published_at: `${r.date}T12:00:00Z`,
        status: "publie",
        is_demo: false,
        data_source_id: source.id,
      }));
      const { data: added, error: ne } = await db
        .from("news_articles")
        .upsert(news, { onConflict: "original_url", ignoreDuplicates: true })
        .select("original_url");
      if (ne) throw new Error(`actualités : ${ne.message}`);
      const addedUrls = new Set((added ?? []).map((n) => n.original_url));
      const kept = news.filter((n) => addedUrls.has(n.original_url!));
      result.news += kept.length;
      fresh.push(...kept);
      if (kept.length && !freshCompanies.some((c) => c.id === company.id))
        freshCompanies.push({
          id: company.id,
          name: company.name,
          symbols: [symbol!],
        });
    }
  };

  try {
    // 1. Liste des émetteurs, une fois par semaine : repère ceux qui n'ont pas de correspondance
    if (!state.listCheckedOn || state.listCheckedOn < shift(today, -7)) {
      const first = parseReportIssuers(await read(BRVM_REPORTS_PATH));
      result.pages.push("Liste des émetteurs (page 1)");
      if (!first.issuers.length)
        throw new Error(
          "Liste des émetteurs illisible (mise en page modifiée ?).",
        );
      const issuers = [...first.issuers];
      for (let p = 1; p <= Math.min(first.lastPage, 5) && canFetch(); p++) {
        issuers.push(
          ...parseReportIssuers(await read(`${BRVM_REPORTS_PATH}?page=${p}`))
            .issuers,
        );
        result.pages.push(`Liste des émetteurs (page ${p + 1})`);
      }
      state.unmapped = issuers
        .filter((i) => !REPORT_ISSUERS[i.slug])
        .map((i) => i.name);
      state.listCheckedOn = today;
    }

    // 2. À tour de rôle : la page la plus récente d'un émetteur, puis une page d'historique
    const slugs = Object.keys(REPORT_ISSUERS);
    const seen = new Set(state.seen ?? []);
    const backfill = state.backfill ?? [];
    let turn = 0;
    while (canFetch()) {
      const fromBackfill = turn % 2 === 1 && backfill.length > 0;
      turn++;
      let slug: string;
      let page = 0;
      if (fromBackfill) {
        const [s, p] = backfill.shift()!.split(":");
        slug = s;
        page = Number(p);
      } else {
        slug = slugs[(state.cursor ?? 0) % slugs.length];
        state.cursor = ((state.cursor ?? 0) + 1) % slugs.length;
      }
      if (!REPORT_ISSUERS[slug]) continue;
      const path = `${BRVM_REPORT_ISSUER_PATH}${slug}${page ? `?page=${page}` : ""}`;
      const parsed = parseIssuerReports(await read(path), slug);
      result.pages.push(`${slug}${page ? ` (page ${page + 1})` : ""}`);
      result.misfiled += parsed.misfiled;
      await save(slug, parsed.reports);
      if (!page && !seen.has(slug)) {
        seen.add(slug);
        for (
          let p = 1;
          p <= Math.min(parsed.lastPage, MAX_BACKFILL_PAGES - 1);
          p++
        )
          backfill.push(`${slug}:${p}`);
      }
      // Tour complet sans historique à lire : inutile de relire les mêmes pages dans ce passage
      if (!backfill.length && turn >= slugs.length) break;
    }
    state.seen = [...seen];
    state.backfill = backfill;
  } catch (e) {
    error =
      e instanceof Error
        ? e.name === "TimeoutError"
          ? "Le site n'a pas répondu à temps."
          : redactErrorMessage(e.message)
        : "Erreur inconnue";
  }

  result.unmapped = state.unmapped ?? [];
  await db
    .from("data_sources")
    .update({
      sync_state:
        state as unknown as Database["public"]["Tables"]["data_sources"]["Update"]["sync_state"],
      status: error ? "erreur" : "ok",
      last_error: error,
      ...(error ? {} : { last_sync_at: new Date().toISOString() }),
    })
    .eq("id", source.id);
  if (fresh.length) {
    try {
      result.notified = await notifyFollowers(db, fresh, freshCompanies);
    } catch (e) {
      console.error(
        "[rapports] notifications",
        e instanceof Error ? redactErrorMessage(e.message) : e,
      );
    }
  }
  return error ? { ...result, error } : result;
}
