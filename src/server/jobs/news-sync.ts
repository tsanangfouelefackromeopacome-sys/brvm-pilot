import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FeedFetchError, fetchFeed } from "@/lib/news/fetch-feed";
import { parseFeed } from "@/lib/news/rss";
import type { Database } from "@/lib/supabase/database.types";
import { redactErrorMessage } from "@/lib/security/redact";

type Db = SupabaseClient<Database>;

export interface NewsSource {
  id: string;
  name: string;
  url: string | null;
  news_category: string | null;
}

export interface NewsSyncResult {
  sourceId: string;
  name: string;
  status: "ok" | "erreur";
  imported: number;
  error?: string;
}

const PLACEHOLDER_SUMMARY = "Résumé à rédiger avant publication. Consultez l'article original.";
type NewsCategory = Database["public"]["Tables"]["news_articles"]["Insert"]["category"];

/**
 * Importe les nouveaux articles d'une source autorisée, en BROUILLON.
 * Un administrateur relit, rédige un résumé original et publie.
 * Fonctionne avec le client d'un administrateur (RLS) ou le client de service (cron).
 */
export async function syncNewsSource(db: Db, source: NewsSource): Promise<NewsSyncResult> {
  const base = { sourceId: source.id, name: source.name };
  const finish = async (status: "ok" | "erreur", last_error: string | null) => {
    await db
      .from("data_sources")
      .update({ status, last_error, ...(status === "ok" ? { last_sync_at: new Date().toISOString() } : {}) })
      .eq("id", source.id);
  };

  try {
    if (!source.url) throw new FeedFetchError("Aucune adresse de flux.");
    const items = parseFeed(await fetchFeed(source.url));
    if (items.length === 0) {
      await finish("ok", "Aucun article lisible dans ce flux.");
      return { ...base, status: "ok", imported: 0 };
    }

    const { data: existing } = await db.from("news_articles").select("original_url").in("original_url", items.map((i) => i.url));
    const known = new Set((existing ?? []).map((e) => e.original_url));
    let imported = 0;
    for (const item of items) {
      if (known.has(item.url)) continue;
      const { error } = await db.from("news_articles").insert({
        category: (source.news_category ?? "actualites_brvm") as NewsCategory,
        title: item.title,
        source_name: source.name,
        original_url: item.url,
        summary: item.excerpt.length >= 10 ? item.excerpt : PLACEHOLDER_SUMMARY,
        published_at: item.publishedAt,
        status: "brouillon",
        data_source_id: source.id,
        is_demo: false,
      });
      if (!error) imported += 1;
      else if (error.code !== "23505") throw new Error("Enregistrement des articles impossible.");
    }
    await finish("ok", null);
    return { ...base, status: "ok", imported };
  } catch (error) {
    const message = error instanceof FeedFetchError ? error.message : error instanceof Error ? redactErrorMessage(error.message) : "Erreur inconnue";
    await finish("erreur", message);
    return { ...base, status: "erreur", imported: 0, error: message };
  }
}

/** Synchronise toutes les sources RSS activées (appelé par la tâche planifiée). */
export async function syncNewsSources(db: Db): Promise<NewsSyncResult[]> {
  const { data: sources } = await db
    .from("data_sources")
    .select("id, name, url, news_category")
    .eq("kind", "actualites")
    .eq("provider", "rss_autorise")
    .eq("is_enabled", true);
  const results: NewsSyncResult[] = [];
  for (const s of sources ?? []) results.push(await syncNewsSource(db, s));
  return results;
}
