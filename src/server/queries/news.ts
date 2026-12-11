import "server-only";
import { NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { createClient } from "@/lib/supabase/server";

export const NEWS_PAGE_SIZE = 10;
export const ADMIN_NEWS_PAGE_SIZE = 20;

/** Actualités publiées (RLS : statut « publie » pour les membres). */
export async function getNewsPage({ category, page = 1 }: { category?: string; page?: number }) {
  const supabase = await createClient();
  const from = (page - 1) * NEWS_PAGE_SIZE;
  let q = supabase
    .from("news_articles")
    .select("id, category, title, source_name, original_url, summary, published_at, is_demo", { count: "exact" })
    .eq("status", "publie")
    .order("published_at", { ascending: false })
    .range(from, from + NEWS_PAGE_SIZE - 1);
  if (category && NEWS_CATEGORY_LABEL[category]) q = q.eq("category", category as never);
  const { data, count } = await q;
  return { articles: data ?? [], total: count ?? 0 };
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
