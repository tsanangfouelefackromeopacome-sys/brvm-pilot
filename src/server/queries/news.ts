import "server-only";
import { NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import type { ActorRating } from "@/lib/news/actors";
import { createClient } from "@/lib/supabase/server";

export const NEWS_PAGE_SIZE = 10;
export const ADMIN_NEWS_PAGE_SIZE = 20;

/** Recherche sans accents (la colonne `search` est calculée sur un texte sans accents). */
export function searchTerms(q: string | undefined) {
  const t = (q ?? "")
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}\s"'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return t.length >= 2 ? t : null;
}

const NEWS_COLUMNS =
  "id, category, title, source_name, original_url, document_url, summary, published_at, is_demo, issuer, doc_type, company:companies(name, securities(symbol))";

/** Actualités publiées (RLS : statut « publie » pour les membres), avec recherche plein texte. */
export async function getNewsPage({ category, page = 1, q, symbol }: { category?: string; page?: number; q?: string; symbol?: string }) {
  const supabase = await createClient();
  const from = (page - 1) * NEWS_PAGE_SIZE;
  let query = supabase
    .from("news_articles")
    .select(NEWS_COLUMNS, { count: "exact" })
    .eq("status", "publie")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + NEWS_PAGE_SIZE - 1);
  if (category && NEWS_CATEGORY_LABEL[category]) query = query.eq("category", category as never);
  const terms = searchTerms(q);
  if (terms) query = query.textSearch("search", terms, { config: "french", type: "websearch" });
  let company: { id: string; name: string } | null = null;
  if (symbol && /^[A-Z0-9]{2,12}$/.test(symbol)) {
    const { data: sec } = await supabase.from("securities").select("companies(id, name)").eq("symbol", symbol).maybeSingle();
    company = sec?.companies ?? null;
    query = query.eq("company_id", company?.id ?? "00000000-0000-0000-0000-000000000000");
  }
  const { data, count } = await query;
  return { articles: (data ?? []).map(toCard), total: count ?? 0, company };
}

type NewsRow = {
  id: string;
  category: string;
  title: string;
  source_name: string;
  original_url: string | null;
  document_url: string | null;
  summary: string;
  published_at: string;
  is_demo: boolean;
  issuer: string | null;
  doc_type: string | null;
  company: { name: string; securities: { symbol: string }[] } | null;
};

function toCard(r: NewsRow) {
  const { company, ...rest } = r;
  return { ...rest, companySymbol: company?.securities?.[0]?.symbol ?? null };
}

/**
 * Publications officielles en lien avec une question (assistant IA) : mots significatifs
 * de la question cherchés avec « ou », puis les plus récentes en premier.
 */
export async function findNewsForQuestion(question: string, limit = 6) {
  const words = [...new Set((searchTerms(question) ?? "").toLowerCase().split(" ").filter((w) => w.length >= 4 && !/^(quel|quelle|quels|quelles|comment|pourquoi|est-ce|cette|votre|notre|dans|avec|pour|sont|leur|leurs|faire|bourse|action|actions)$/.test(w)))].slice(0, 8);
  const supabase = await createClient();
  let query = supabase
    .from("news_articles")
    .select("title, issuer, source_name, summary, published_at, original_url, document_url")
    .eq("status", "publie")
    .eq("is_demo", false)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (words.length) query = query.textSearch("search", words.join(" or "), { config: "french", type: "websearch" });
  else query = query.not("doc_type", "is", null);
  const { data } = await query;
  return (data ?? []).map((n) => ({
    date: n.published_at.slice(0, 10),
    title: n.title,
    source: n.source_name,
    issuer: n.issuer,
    summary: n.summary,
    url: n.document_url ?? n.original_url,
  }));
}

/** Dernières publications officielles (tableau de bord, fiche société…). */
export async function getLatestOfficialNews(limit = 5) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("news_articles")
    .select(NEWS_COLUMNS)
    .eq("status", "publie")
    .not("doc_type", "is", null)
    .order("published_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map(toCard);
}

/** Annuaire des sociétés cotées : référentiel, coordonnées publiées par la BRVM, nombre d'annonces récentes. */
export async function getListedCompaniesDirectory() {
  const supabase = await createClient();
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const [{ data: companies }, { data: recent }] = await Promise.all([
    supabase
      .from("companies")
      .select("id, name, slug, sector, country, website, head_office, phone, email, brvm_url, securities(symbol, security_type, is_active)")
      .order("name"),
    supabase
      .from("news_articles")
      .select("company_id, published_at, title")
      .eq("status", "publie")
      .not("company_id", "is", null)
      .gte("published_at", since)
      .order("published_at", { ascending: false })
      .limit(1000),
  ]);
  const stats = new Map<string, { count: number; last: { title: string; published_at: string } | null }>();
  for (const n of recent ?? []) {
    const s = stats.get(n.company_id!) ?? { count: 0, last: null };
    s.count++;
    if (!s.last) s.last = { title: n.title, published_at: n.published_at };
    stats.set(n.company_id!, s);
  }
  return (companies ?? []).map((c) => ({
    ...c,
    symbol: c.securities?.find((s) => s.security_type === "action" && s.is_active)?.symbol ?? c.securities?.[0]?.symbol ?? null,
    announcements: stats.get(c.id)?.count ?? 0,
    lastAnnouncement: stats.get(c.id)?.last ?? null,
  }));
}

const ACTOR_COLUMNS = "id, name, type_label, country, legal_form, approval_ref, approval_date, head_office, phone, email, website, is_active, synced_at";

/** Acteurs agréés par l'AMF-UMOA (liste publique). */
export async function getMarketActors() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_actors")
    .select(`${ACTOR_COLUMNS}, website_verified, website_verified_on, website_hidden, email_override, phone_override, head_office_override, account_minimum`)
    .eq("is_active", true)
    .order("type_label")
    .order("name");
  if (!error) return data ?? [];
  // Base pas encore à jour (colonnes de correction absentes) : la liste officielle reste affichée
  const { data: official } = await supabase.from("market_actors").select(ACTOR_COLUMNS).eq("is_active", true).order("type_label").order("name");
  return (official ?? []).map((a) => ({
    ...a,
    website_verified: null,
    website_verified_on: null,
    website_hidden: false,
    email_override: null,
    phone_override: null,
    head_office_override: null,
    account_minimum: null,
  }));
}

/** Moyenne des étoiles données par les membres à chaque acteur agréé (avis rejetés exclus). */
export async function getActorRatings(): Promise<Map<string, ActorRating>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("actor_rating_summary");
  return new Map((data ?? []).map((r) => [r.actor_id, { reviews: r.reviews, average: Number(r.average), stars: r.stars }]));
}

/** Liste d'administration (tous statuts). La RLS réserve les brouillons aux administrateurs. */
export async function getAdminNews({ status, category, page = 1 }: { status?: string; category?: string; page?: number }) {
  const supabase = await createClient();
  const from = (page - 1) * ADMIN_NEWS_PAGE_SIZE;
  let q = supabase
    .from("news_articles")
    .select("id, category, title, source_name, original_url, summary, published_at, status, is_demo, data_source_id, data_sources(name, provider)", {
      count: "exact",
    })
    .order("published_at", { ascending: false })
    .range(from, from + ADMIN_NEWS_PAGE_SIZE - 1);
  if (status && ["brouillon", "publie", "archive"].includes(status)) q = q.eq("status", status as never);
  if (category && NEWS_CATEGORY_LABEL[category]) q = q.eq("category", category as never);
  const { data, count } = await q;
  return { articles: data ?? [], total: count ?? 0 };
}

/** Sources de données (marché et actualités) pour l'administration. */
export async function getDataSources() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("data_sources")
    .select("id, code, name, kind, provider, is_demo, is_enabled, url, license_note, status, last_sync_at, last_error, news_category")
    .order("kind")
    .order("name");
  return data ?? [];
}

/** Dernières tentatives d'import du Bulletin Officiel de la Cote (administration). */
export async function getBocImportRuns(limit = 12) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("market_import_runs")
    .select("id, ran_at, trigger, outcome, session_date, message")
    .order("ran_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
