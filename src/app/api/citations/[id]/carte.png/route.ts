import { createClient as createAnonClient } from "@supabase/supabase-js";
import { cardFileName } from "@/lib/content/quote-card-layout";
import { quoteCardPath } from "@/lib/content/founder";
import type { Database } from "@/lib/supabase/database.types";
import { publicSupabaseEnv } from "@/lib/supabase/public-env";
import { createClient } from "@/lib/supabase/server";
import { publicSiteUrl } from "@/lib/site";
import { renderQuoteCard } from "@/server/quote-card";

export const runtime = "nodejs";

const COLUMNS = "id, text, author_name, author_verified, is_published, highlights, updated_at";

/**
 * Image d'une citation publiée (PNG 1080 × 1080), à télécharger ou partager.
 * Lecture sans session (citations publiées uniquement) : l'image peut être mise en
 * cache par le CDN. Une citation non publiée n'est visible que par un administrateur, sans cache.
 * ?v=… : version (date de modification) ; ?telecharger=1 : téléchargement.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return new Response("Citation introuvable.", { status: 404 });

  const { url, key } = publicSupabaseEnv();
  const anon = createAnonClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let { data: quote } = await anon.from("quotes").select(COLUMNS).eq("id", id).eq("is_published", true).maybeSingle();
  let isPublic = Boolean(quote);
  if (!quote) {
    // Aperçu d'une citation non publiée : réservé aux administrateurs (politique RLS)
    ({ data: quote } = await (await createClient()).from("quotes").select(COLUMNS).eq("id", id).maybeSingle());
    isPublic = false;
  }
  if (!quote) return new Response("Citation introuvable.", { status: 404 });

  const search = new URL(request.url).searchParams;
  const download = search.get("telecharger") === "1";
  const canonical = quoteCardPath(quote, download);
  const requested = search.get("v");
  // Version périmée ou inventée : redirection vers l'image à jour (évite de régénérer pour rien)
  if (requested !== null && !canonical.includes(`v=${requested}&`) && !canonical.endsWith(`v=${requested}`)) {
    return new Response(null, { status: 307, headers: { Location: canonical, "Cache-Control": "no-store" } });
  }

  const headers: Record<string, string> = {
    "Cache-Control": !isPublic ? "private, no-store" : requested !== null ? "public, max-age=86400, s-maxage=31536000, immutable" : "public, max-age=300, s-maxage=300",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${cardFileName(quote.text)}"`;
  return renderQuoteCard(quote, { host: new URL(publicSiteUrl()).host, headers });
}
