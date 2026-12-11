import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { detectVideoPlatform } from "@/lib/content/videos";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/**
 * Lien « Voir la vidéo » : compte le clic (statistique agrégée de l'administration)
 * puis redirige vers la vidéo sur la plateforme. Seules les vidéos actives et les
 * adresses https des plateformes acceptées sont suivies : aucune redirection ouverte.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fallback = new URL("/inspiration", request.nextUrl.origin);
  if (!z.uuid().safeParse(id).success) return NextResponse.redirect(fallback, 303);

  const supabase = await createClient();
  const { data: video } = await supabase.from("social_videos").select("id, url").eq("id", id).eq("is_active", true).maybeSingle();
  if (!video || !detectVideoPlatform(video.url)) return NextResponse.redirect(fallback, 303);

  if (rateLimit(await clientKey("clic-video"), 30, 60_000).ok) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.from("app_events").insert({ event_type: "clic_video", entity_type: "social_video", entity_id: video.id, user_id: user?.id ?? null });
  }
  return NextResponse.redirect(video.url, 303);
}
