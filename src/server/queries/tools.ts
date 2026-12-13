import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { BreadthSession } from "@/lib/tools/market-breadth";

/**
 * Séances officielles (Bulletin Officiel de la Cote) avec le nombre de hausses, baisses et
 * valeurs inchangées, et la variation du BRVM Composite ce jour-là.
 */
export const getBreadthSessions = cache(async (limit = 250): Promise<{ sessions: BreadthSession[]; sourceUrl: string | null }> => {
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("market_sessions")
    .select("session_date, up_count, down_count, flat_count, source_url")
    .order("session_date", { ascending: false })
    .limit(limit);
  const complete = (rows ?? []).filter((r) => r.up_count != null && r.down_count != null && r.flat_count != null);
  if (!complete.length) return { sessions: [], sourceUrl: null };

  const { data: index } = await supabase.from("market_indices").select("id").eq("code", "BRVM_COMPOSITE").maybeSingle();
  const changes = new Map<string, number | null>();
  if (index) {
    const dates = complete.map((r) => r.session_date);
    const { data: values } = await supabase
      .from("market_index_values")
      .select("value_date, change_pct, is_demo")
      .eq("index_id", index.id)
      .in("value_date", dates);
    for (const v of values ?? []) if (!v.is_demo) changes.set(v.value_date, v.change_pct);
  }

  return {
    sessions: complete.map((r) => ({
      date: r.session_date,
      up: r.up_count!,
      down: r.down_count!,
      flat: r.flat_count!,
      indexChangePct: changes.get(r.session_date) ?? null,
    })),
    sourceUrl: complete[0].source_url,
  };
});

/** Titres des cours publiés de l'Académie, par slug */
export const getCourseTitles = cache(async (): Promise<Record<string, string>> => {
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("slug, title").eq("is_published", true);
  return Object.fromEntries((data ?? []).map((c) => [c.slug, c.title]));
});
