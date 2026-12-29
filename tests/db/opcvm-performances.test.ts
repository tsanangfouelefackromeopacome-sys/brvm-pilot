/**
 * OPCVM : valeurs de référence « depuis janvier » et « sur 1 an » et ruptures de l'historique (vue
 * fund_performance_refs), lecture publique. Contre la base Supabase LOCALE, avec des fonds de TEST
 * (« FCP TSTPERF… », années 2018-2019), supprimés à la fin. Ne JAMAIS lancer contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { oneYearTargetDate, performanceSince, ytdTargetDate } from "@/lib/market/funds";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const LAST = "2019-06-14";
// Fonds régulier : VL fin décembre 2018 et un an avant la dernière VL
const STEADY = [
  { nav_date: "2018-06-13", nav: 1000 },
  { nav_date: "2018-06-15", nav: 1001 },
  { nav_date: "2018-12-28", nav: 1040 },
  { nav_date: "2019-01-02", nav: 1041 },
  { nav_date: LAST, nav: 1092 },
];
// Fonds dont la VL est divisée par 10 en mars 2019 (division de parts ou correction du bulletin)
const BROKEN = [
  { nav_date: "2018-06-14", nav: 10000 },
  { nav_date: "2018-12-31", nav: 10400 },
  { nav_date: "2019-03-15", nav: 10500 },
  { nav_date: "2019-03-22", nav: 1052 },
  { nav_date: LAST, nav: 1070 },
];

describe.skipIf(!isLocal || !secretKey || !publishableKey)("OPCVM : performances depuis janvier et sur 1 an (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anon: SupabaseClient<Database> = createClient<Database>(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const ids: Record<string, string> = {};

  const cleanup = () => db.from("funds").delete().like("name_key", "FCP TSTPERF %");

  beforeAll(async () => {
    await cleanup();
    for (const [word, navs] of [
      ["STABLE", STEADY],
      ["RUPTURE", BROKEN],
    ] as const) {
      const last = navs[navs.length - 1];
      const { data, error } = await db
        .from("funds")
        .insert({ name: `FCP TSTPERF ${word}`, name_key: `FCP TSTPERF ${word}`, slug: `fcp-tstperf-${word.toLowerCase()}`, periodicity: "hebdomadaire", nav: last.nav, nav_date: last.nav_date, last_seen_on: LAST })
        .select("id")
        .single();
      expect(error).toBeNull();
      ids[word] = data!.id;
      const { error: navError } = await db.from("fund_navs").insert(navs.map((n) => ({ ...n, fund_id: data!.id, session_date: n.nav_date })));
      expect(navError).toBeNull();
    }
  });

  afterAll(async () => {
    await cleanup();
  });

  it("trouve la dernière VL au plus tard le 31 décembre précédent et un an avant la dernière VL, lisible sans compte", async () => {
    const { data, error } = await anon.from("fund_performance_refs").select("*").eq("fund_id", ids.STABLE).single();
    expect(error).toBeNull();
    expect(data).toMatchObject({ ytd_ref_date: "2018-12-28", year_ref_date: "2018-06-13", last_break_date: null });
    const ytd = performanceSince(1092, { date: data!.ytd_ref_date!, nav: Number(data!.ytd_ref_nav) }, ytdTargetDate(LAST), "hebdomadaire", data!.last_break_date);
    const year = performanceSince(1092, { date: data!.year_ref_date!, nav: Number(data!.year_ref_nav) }, oneYearTargetDate(LAST), "hebdomadaire", data!.last_break_date);
    expect(ytd).toBeCloseTo(5);
    expect(year).toBeCloseTo(9.2);
  });

  it("repère la rupture de l'historique et refuse de calculer à travers", async () => {
    const { data } = await anon.from("fund_performance_refs").select("*").eq("fund_id", ids.RUPTURE).single();
    expect(data).toMatchObject({ ytd_ref_date: "2018-12-31", last_break_date: "2019-03-22" });
    expect(performanceSince(1070, { date: data!.ytd_ref_date!, nav: Number(data!.ytd_ref_nav) }, ytdTargetDate(LAST), "hebdomadaire", data!.last_break_date)).toBeNull();
  });

  it("n'accepte aucune écriture par le public", async () => {
    const { error } = await anon.from("fund_navs").insert({ fund_id: ids.STABLE, nav_date: "2019-06-21", nav: 2000, session_date: "2019-06-21" });
    expect(error).not.toBeNull();
  });
});
