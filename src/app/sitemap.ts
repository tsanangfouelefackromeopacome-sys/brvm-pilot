import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { publicSupabaseEnv } from "@/lib/supabase/public-env";
import { sitemapEntries } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

/** Régénéré au plus une fois par jour (nouvelles définitions du lexique). */
export const revalidate = 86400;

/** Définitions publiées du lexique (lecture publique, sans session). */
async function publishedTerms() {
  try {
    const { url, key } = publicSupabaseEnv();
    const supabase = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase.from("glossary_terms").select("slug, updated_at").eq("is_published", true).order("term").limit(5000);
    return error ? [] : (data ?? []);
  } catch {
    // Base indisponible : le plan du site garde au moins les pages publiques.
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(siteUrl(), await publishedTerms());
}
