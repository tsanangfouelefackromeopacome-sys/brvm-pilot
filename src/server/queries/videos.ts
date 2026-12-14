import "server-only";
import { createClient } from "@/lib/supabase/server";
import { VIDEO_THEMES, type VideoTheme } from "@/lib/videos/youtube";
import { searchTerms } from "./news";

export const VIDEO_PAGE_SIZE = 12;

const COLUMNS = "id, youtube_id, title, description, channel_title, published_at, is_founder, theme, embeddable, duration_seconds";

export type LibraryVideo = {
  id: string;
  youtube_id: string;
  title: string;
  description: string;
  channel_title: string;
  published_at: string;
  is_founder: boolean;
  theme: string;
  embeddable: boolean;
  duration_seconds: number | null;
};

async function block(founder: boolean, { theme, q, page }: { theme?: VideoTheme; q?: string; page: number }) {
  const supabase = await createClient();
  let query = supabase
    .from("brvm_videos")
    .select(COLUMNS, { count: "exact" })
    .eq("status", "visible")
    .eq("is_founder", founder)
    .order("published_at", { ascending: false })
    .range((page - 1) * VIDEO_PAGE_SIZE, page * VIDEO_PAGE_SIZE - 1);
  if (theme) query = query.eq("theme", theme);
  const terms = searchTerms(q);
  if (terms) query = query.textSearch("search", terms, { config: "french", type: "websearch" });
  const { data, count } = await query;
  return { items: (data ?? []) as LibraryVideo[], total: count ?? 0 };
}

/**
 * Vidéothèque : d'abord les vidéos du fondateur, puis celles des autres chaînes,
 * chacune de la plus récente à la plus ancienne (RLS : vidéos visibles, membres connectés).
 */
export async function getVideoLibrary(opts: { theme?: VideoTheme; q?: string; founderPage?: number; othersPage?: number }) {
  const supabase = await createClient();
  const [founder, others, themes] = await Promise.all([
    block(true, { theme: opts.theme, q: opts.q, page: opts.founderPage ?? 1 }),
    block(false, { theme: opts.theme, q: opts.q, page: opts.othersPage ?? 1 }),
    supabase.from("brvm_videos").select("theme").eq("status", "visible").limit(5000),
  ]);
  const counts = new Map<string, number>();
  for (const r of themes.data ?? []) counts.set(r.theme, (counts.get(r.theme) ?? 0) + 1);
  return {
    founder,
    others,
    themeCounts: (Object.keys(VIDEO_THEMES) as VideoTheme[]).map((code) => ({ code, count: counts.get(code) ?? 0 })),
    total: themes.data?.length ?? 0,
  };
}
