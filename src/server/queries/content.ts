import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";

/** Statuts visibles du public (les administrateurs voient aussi les brouillons via RLS : on filtre explicitement). */
const PUBLISHED = ["publie", "programme"];

export function dayNumber(dateISO: string) {
  return Math.floor(Date.parse(`${dateISO}T00:00:00Z`) / 86_400_000);
}

/** Jour ISO de la semaine (1 = lundi … 7 = dimanche) */
export function isoWeekday(dateISO: string) {
  const d = new Date(`${dateISO}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Citation du jour : citation programmée ce jour, sinon rotation déterministe. */
export const getQuoteOfTheDay = cache(async (date: string = todayISO()) => {
  const supabase = await createClient();
  const { data: scheduled } = await supabase.from("quotes").select("*").eq("scheduled_for", date).maybeSingle();
  if (scheduled) return scheduled;
  const { data: all } = await supabase.from("quotes").select("*").eq("is_published", true).order("created_at").order("id");
  if (!all?.length) return null;
  return all[dayNumber(date) % all.length];
});

/** Publication du jour selon le calendrier éditorial (catégorie du jour de la semaine). */
export const getPostOfTheDay = cache(async (date: string = todayISO()) => {
  const supabase = await createClient();
  const weekday = isoWeekday(date);
  const { data } = await supabase
    .from("inspiration_posts")
    .select("*, inspiration_categories!inner(code, name, weekday)")
    .eq("inspiration_categories.weekday", weekday)
    .in("status", PUBLISHED)
    .lte("publish_date", date)
    .order("publish_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
});

/** Conseil du jour (catégories « Conseil de l'investisseur » et « Astuce BRVM ») */
export const getTipOfTheDay = cache(async (date: string = todayISO()) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("inspiration_posts")
    .select("id, title, body, video_id, inspiration_categories!inner(code, name)")
    .in("inspiration_categories.code", ["conseil_investisseur", "astuce_brvm"])
    .in("status", PUBLISHED)
    .lte("publish_date", date)
    .order("publish_date", { ascending: false })
    .limit(10);
  if (!data?.length) return null;
  return data[dayNumber(date) % data.length];
});

export const getGlossary = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("glossary_terms").select("*").eq("is_published", true).order("term");
  return data ?? [];
});

export async function getLatestNews(limit = 5, category?: string) {
  const supabase = await createClient();
  let q = supabase
    .from("news_articles")
    .select("id, category, title, source_name, original_url, summary, published_at, is_demo")
    .eq("status", "publie")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (category) q = q.eq("category", category);
  const { data } = await q;
  return data ?? [];
}

export async function getLatestPublications(limit = 4) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("company_publications")
    .select("id, title, publication_type, published_on, url, is_demo, companies(name, slug, securities(symbol))")
    .order("published_on", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getAcademyProgress() {
  const supabase = await createClient();
  const [{ count: total }, { count: done }] = await Promise.all([
    supabase.from("lessons").select("id", { count: "exact", head: true }).eq("is_published", true),
    supabase.from("learning_progress").select("lesson_id", { count: "exact", head: true }),
  ]);
  return { total: total ?? 0, completed: done ?? 0 };
}

export async function getFavoriteIds(entityType: "inspiration_post" | "quote" | "glossary_term" | "lesson" | "news_article") {
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("entity_id").eq("entity_type", entityType);
  return new Set((data ?? []).map((f) => f.entity_id));
}

const POST_FIELDS = "id, title, body, author_name, author_verified, source_label, source_url, publish_date, video_id, inspiration_categories!inner(code, name)";

/** Dernière publication de chacune des catégories demandées. */
export async function getLatestPostsByCategory(codes: string[], date: string = todayISO()) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("inspiration_posts")
    .select(POST_FIELDS)
    .in("inspiration_categories.code", codes)
    .in("status", PUBLISHED)
    .lte("publish_date", date)
    .order("publish_date", { ascending: false })
    .limit(60);
  const out: Record<string, NonNullable<typeof data>[number]> = {};
  for (const p of data ?? []) {
    const code = p.inspiration_categories.code;
    if (!out[code]) out[code] = p;
  }
  return out;
}

export const ARCHIVE_PAGE_SIZE = 12;

/** Archives des publications (filtre catégorie, recherche, pagination). */
export async function getInspirationArchive({ category, search, page = 1 }: { category?: string; search?: string; page?: number }) {
  const supabase = await createClient();
  const from = (Math.max(1, page) - 1) * ARCHIVE_PAGE_SIZE;
  let q = supabase
    .from("inspiration_posts")
    .select(POST_FIELDS, { count: "exact" })
    .in("status", PUBLISHED)
    .lte("publish_date", todayISO())
    .order("publish_date", { ascending: false })
    .range(from, from + ARCHIVE_PAGE_SIZE - 1);
  if (category) q = q.eq("inspiration_categories.code", category);
  if (search) {
    const term = search.replace(/[%_,()]/g, " ").trim().slice(0, 60);
    if (term) q = q.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
  }
  const { data, count } = await q;
  return { posts: data ?? [], total: count ?? 0 };
}

export async function getInspirationCategories() {
  const supabase = await createClient();
  const { data } = await supabase.from("inspiration_categories").select("code, name, description, weekday").order("position");
  return data ?? [];
}

/** Contenus mis en favori par l'utilisateur (publications, citations, lexique, leçons, actualités). */
export async function getFavoriteContents() {
  const supabase = await createClient();
  const { data: favs } = await supabase.from("favorites").select("entity_type, entity_id, created_at").order("created_at", { ascending: false }).limit(200);
  const ids = (t: string) => (favs ?? []).filter((f) => f.entity_type === t).map((f) => f.entity_id);
  const [posts, quotes, terms, lessons, news] = await Promise.all([
    ids("inspiration_post").length
      ? supabase.from("inspiration_posts").select(POST_FIELDS).in("id", ids("inspiration_post")).in("status", PUBLISHED)
      : Promise.resolve({ data: [] as never[] }),
    ids("quote").length ? supabase.from("quotes").select("*").in("id", ids("quote")) : Promise.resolve({ data: [] as never[] }),
    ids("glossary_term").length
      ? supabase.from("glossary_terms").select("id, term, slug, simple_definition").in("id", ids("glossary_term"))
      : Promise.resolve({ data: [] as never[] }),
    // Leçons : la RLS ne renvoie que celles auxquelles l'utilisateur a accès
    ids("lesson").length
      ? supabase.from("lessons").select("id, title, slug, duration_minutes, courses(slug, title)").in("id", ids("lesson"))
      : Promise.resolve({ data: [] as never[] }),
    ids("news_article").length
      ? supabase
          .from("news_articles")
          .select("id, category, title, source_name, original_url, summary, published_at, is_demo")
          .in("id", ids("news_article"))
          .eq("status", "publie")
      : Promise.resolve({ data: [] as never[] }),
  ]);
  return { posts: posts.data ?? [], quotes: quotes.data ?? [], terms: terms.data ?? [], lessons: lessons.data ?? [], news: news.data ?? [] };
}

/** Citations passées (archives) — rotation et programmation confondues. */
export async function getQuotes() {
  const supabase = await createClient();
  const { data } = await supabase.from("quotes").select("*").eq("is_published", true).order("created_at", { ascending: false }).limit(200);
  return data ?? [];
}

// -----------------------------------------------------------------------------
// Vidéos des réseaux sociaux
// -----------------------------------------------------------------------------

const VIDEO_FIELDS = "id, platform, title, url, published_on";

/** Vidéo active la plus récente (proposée quand un contenu n'a pas de vidéo associée). */
export const getLatestVideo = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("social_videos")
    .select(VIDEO_FIELDS)
    .eq("is_active", true)
    .order("published_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
});

/**
 * Vidéos à afficher pour une liste de contenus : la vidéo associée si elle est
 * active ; sinon, avec `fallback` (citation du jour), la plus récente.
 */
export async function resolveVideos(videoIds: (string | null | undefined)[]) {
  const ids = [...new Set(videoIds.filter((v): v is string => Boolean(v)))];
  const supabase = await createClient();
  const [latest, linked] = await Promise.all([
    getLatestVideo(),
    ids.length ? supabase.from("social_videos").select(VIDEO_FIELDS).in("id", ids).eq("is_active", true) : Promise.resolve({ data: [] }),
  ]);
  const byId = new Map((linked.data ?? []).map((v) => [v.id, v]));
  return (videoId: string | null | undefined, { fallback = false }: { fallback?: boolean } = {}) =>
    (videoId && byId.get(videoId)) || (fallback ? latest : null) || null;
}

/** Vidéos proposées dans les formulaires de l'administration (actives d'abord). */
export async function getVideoOptions() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("social_videos")
    .select("id, platform, title, published_on, is_active")
    .order("is_active", { ascending: false })
    .order("published_on", { ascending: false })
    .limit(200);
  return data ?? [];
}
