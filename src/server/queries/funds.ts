import "server-only";
import { cache } from "react";
import { fundLegalForm, matchManager, type FundLegalForm } from "@/lib/market/funds";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Fund = Database["public"]["Tables"]["funds"]["Row"];
export type FundNav = Database["public"]["Tables"]["fund_navs"]["Row"];

/** Libellé AMF-UMOA des sociétés de gestion d'OPCVM (liste des acteurs agréés). */
export const SGO_TYPE_LABEL = "Sociétés de Gestion d'OPCVM";

/** Lien vers la société de gestion dans la liste des acteurs agréés. */
export function managerHref(manager: { name: string; type_label: string }) {
  const params = new URLSearchParams({ type: manager.type_label, q: manager.name.slice(0, 60) });
  return `/actualites/agrees?${params.toString()}`;
}

export interface FundManager {
  id: string;
  name: string;
  country: string | null;
  type_label: string;
}

/** Sociétés de gestion d'OPCVM et SICAV agréées (pour la forme juridique et le lien vers la SGO). */
const getFundActors = cache(async () => {
  const supabase = await createClient();
  // Quelques centaines de lignes au plus : le tri se fait ici
  const { data } = await supabase.from("market_actors").select("id, name, country, type_label, is_active");
  const rows = data ?? [];
  return {
    managers: rows.filter((a) => a.type_label === SGO_TYPE_LABEL && a.is_active).map((a): FundManager => ({ id: a.id, name: a.name, country: a.country, type_label: a.type_label })),
    sicavNames: rows.filter((a) => /SICAV/i.test(a.type_label)).map((a) => a.name),
  };
});

export type FundListItem = Pick<
  Fund,
  | "id"
  | "slug"
  | "name"
  | "manager_name"
  | "depositary_name"
  | "category_code"
  | "periodicity"
  | "origin_value"
  | "origin_date"
  | "nav"
  | "nav_date"
  | "previous_nav"
  | "previous_nav_date"
  | "first_seen_on"
> & {
  legalForm: FundLegalForm | null;
  manager: FundManager | null;
  /** Dernière VL publiée au plus tard le 31 décembre précédent (« depuis janvier »). */
  ytdRef: { date: string; nav: number } | null;
  /** Dernière VL publiée au plus tard un an avant la dernière VL (« sur 1 an »). */
  yearRef: { date: string; nav: number } | null;
  /** Dernière rupture de l'historique (VL ×1,5 ou ÷1,5 d'une publication à l'autre) : pas de performance à travers. */
  lastBreakDate: string | null;
};

const LIST_COLUMNS =
  "id, slug, name, manager_name, depositary_name, category_code, periodicity, origin_value, origin_date, nav, nav_date, previous_nav, previous_nav_date, first_seen_on";

/** OPCVM présents dans le dernier bulletin (les fonds sortis restent consultables par leur fiche). */
export const getFunds = cache(async (): Promise<FundListItem[]> => {
  const supabase = await createClient();
  const [{ data, error }, actors, { data: refs }] = await Promise.all([
    supabase.from("funds").select(LIST_COLUMNS).eq("status", "actif").order("name"),
    getFundActors(),
    // Une ligne par fonds actif (moins de 1 000) : VL de référence lues dans l'historique officiel
    supabase.from("fund_performance_refs").select("fund_id, ytd_ref_date, ytd_ref_nav, year_ref_date, year_ref_nav, last_break_date"),
  ]);
  if (error) throw new Error("Impossible de charger les OPCVM.");
  const refById = new Map((refs ?? []).map((r) => [r.fund_id, r]));
  const ref = (date: string | null | undefined, nav: number | null | undefined) => (date && nav != null ? { date, nav: Number(nav) } : null);
  return (data ?? []).map((f) => {
    const r = refById.get(f.id);
    return {
      ...f,
      legalForm: fundLegalForm(f.name, actors.sicavNames),
      manager: matchManager(f.manager_name, actors.managers),
      ytdRef: ref(r?.ytd_ref_date, r?.ytd_ref_nav),
      yearRef: ref(r?.year_ref_date, r?.year_ref_nav),
      lastBreakDate: r?.last_break_date ?? null,
    };
  });
});

export interface FundSource {
  sessionDate: string;
  bocNumber: number | null;
  sourceUrl: string | null;
}

/** Dernier bulletin dont les valeurs liquidatives ont été lues. */
export const getFundSource = cache(async (): Promise<FundSource | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("market_sessions")
    .select("session_date, boc_number, source_url")
    .eq("fund_status", "ok")
    .order("session_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? { sessionDate: data.session_date, bocNumber: data.boc_number, sourceUrl: data.source_url } : null;
});

const NEWS_COLUMNS = "id, title, source_name, original_url, document_url, published_at, is_demo";

export interface FundNewsItem {
  id: string;
  title: string;
  sourceName: string;
  url: string | null;
  publishedAt: string;
  isDemo: boolean;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Fiche d'un OPCVM : valeurs liquidatives (BOC), actualités liées, autres fonds de la même SGO. */
export async function getFundBySlug(slug: string) {
  if (!SLUG.test(slug) || slug.length > 120) return null;
  const supabase = await createClient();
  const { data: fund } = await supabase.from("funds").select("*").eq("slug", slug).maybeSingle();
  if (!fund) return null;
  const [navs, news, siblings, actors, refs] = await Promise.all([
    supabase.from("fund_navs").select("nav_date, nav").eq("fund_id", fund.id).order("nav_date", { ascending: false }).limit(400),
    supabase
      .from("news_articles")
      .select(`${NEWS_COLUMNS}, fund_news!inner(fund_id)`)
      .eq("fund_news.fund_id", fund.id)
      .eq("status", "publie")
      .order("published_at", { ascending: false })
      .limit(20),
    fund.manager_name
      ? supabase
          .from("funds")
          .select("slug, name, category_code, nav, nav_date", { count: "exact" })
          .eq("manager_name", fund.manager_name)
          .eq("status", "actif")
          .neq("id", fund.id)
          .order("name")
          .limit(12)
      : Promise.resolve({ data: [], count: 0 }),
    getFundActors(),
    supabase.from("fund_performance_refs").select("ytd_ref_date, ytd_ref_nav, year_ref_date, year_ref_nav, last_break_date").eq("fund_id", fund.id).maybeSingle(),
  ]);
  const r = refs.data;
  return {
    fund,
    ytdRef: r?.ytd_ref_date && r.ytd_ref_nav != null ? { date: r.ytd_ref_date, nav: Number(r.ytd_ref_nav) } : null,
    yearRef: r?.year_ref_date && r.year_ref_nav != null ? { date: r.year_ref_date, nav: Number(r.year_ref_nav) } : null,
    lastBreakDate: r?.last_break_date ?? null,
    legalForm: fundLegalForm(fund.name, actors.sicavNames),
    manager: matchManager(fund.manager_name, actors.managers),
    navs: navs.data ?? [],
    news: (news.data ?? []).map(
      (n): FundNewsItem => ({
        id: n.id,
        title: n.title,
        sourceName: n.source_name,
        url: n.document_url ?? n.original_url,
        publishedAt: n.published_at,
        isDemo: n.is_demo,
      }),
    ),
    siblings: siblings.data ?? [],
    siblingCount: siblings.count ?? 0,
  };
}
