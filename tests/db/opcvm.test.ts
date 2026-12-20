/**
 * OPCVM : import des valeurs liquidatives du BOC, nouveaux fonds et fonds sortis, actualités
 * liées, droits d'accès. Contre la base Supabase LOCALE, avec des fonds de TEST (« FCP TSTOPCVM… »,
 * séances de 2020), supprimés à la fin. Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, Json } from "@/lib/supabase/database.types";
import { linkFundNews } from "@/server/jobs/funds";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const D1 = "2020-02-03";
const D2 = "2020-02-04";
const D3 = "2020-02-05";
const fund = (word: string, navs: { date: string; nav: number }[], extra: Record<string, unknown> = {}) => ({
  name: `FCP TSTOPCVM ${word}`,
  name_key: `FCP TSTOPCVM ${word}`,
  slug: `fcp-tstopcvm-${word.toLowerCase()}`,
  manager: "TEST GESTION",
  depositary: "TEST BANQUE",
  category: "D",
  periodicity: "quotidienne",
  origin_value: 1000,
  origin_date: "2019-01-02",
  origin_label: "02/01/2019",
  navs,
  ...extra,
});
const get = async (db: SupabaseClient<Database>, word: string) =>
  (await db.from("funds").select("*").eq("name_key", `FCP TSTOPCVM ${word}`).single()).data!;

describe.skipIf(!isLocal || !secretKey)("OPCVM (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Les règles « premier bulletin » et « fonds sortis » supposent une base sans autres OPCVM
  let otherFunds = 0;

  beforeAll(async () => {
    const { count } = await db.from("funds").select("id", { count: "exact", head: true }).not("name_key", "like", "FCP TSTOPCVM %");
    otherFunds = count ?? 0;
    await db.from("market_sessions").upsert([D1, D2, D3].map((d) => ({ session_date: d, source_url: `https://www.brvm.org/sites/default/files/boc_${d.replaceAll("-", "")}.pdf` })));
  });

  afterAll(async () => {
    await db.from("news_articles").delete().like("original_url", "https://exemple.test/tstopcvm-%");
    await db.from("funds").delete().like("name_key", "FCP TSTOPCVM %");
    await db.from("market_sessions").delete().in("session_date", [D1, D2, D3]);
  });

  it("premier bulletin : liste de départ sans « nouveau fonds », deux dernières VL", async ({ skip }) => {
    if (otherFunds) skip();
    const { data, error } = await db.rpc("import_boc_funds", {
      p_session: D2,
      p_funds: [
        fund("ALPHA", [
          { date: D1, nav: 1500 },
          { date: D2, nav: 1515 },
        ]),
        fund("BETA", [{ date: D2, nav: 2000 }]),
        // Valeur datée après le bulletin : ignorée
        fund("GAMMA", [{ date: D3, nav: 3000 }]),
      ] as Json,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ funds: 3, navs: 3, initial: true, latest: true, new: [], retired: [] });
    expect(await get(db, "ALPHA")).toMatchObject({ status: "actif", first_seen_on: null, last_seen_on: D2, nav: 1515, nav_date: D2, previous_nav: 1500, previous_nav_date: D1 });
    expect(await get(db, "GAMMA")).toMatchObject({ nav: null, nav_date: null });
    const { data: session } = await db.from("market_sessions").select("fund_status, fund_lines").eq("session_date", D2).single();
    expect(session).toEqual({ fund_status: "ok", fund_lines: 3 });
  });

  it("bulletin suivant : nouveau fonds, fonds absent marqué sorti, VL corrigée", async ({ skip }) => {
    if (otherFunds) skip();
    const { data, error } = await db.rpc("import_boc_funds", {
      p_session: D3,
      p_funds: [
        fund("ALPHA", [
          { date: D2, nav: 1516 },
          { date: D3, nav: 1530 },
        ], { manager: "TEST GESTION SA" }),
        fund("GAMMA", [{ date: D3, nav: 3000 }]),
        fund("DELTA", [{ date: D3, nav: 1000 }]),
      ] as Json,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ initial: false, latest: true, new: ["FCP TSTOPCVM DELTA"], retired: ["FCP TSTOPCVM BETA"] });
    expect(await get(db, "ALPHA")).toMatchObject({ manager_name: "TEST GESTION SA", nav: 1530, previous_nav: 1516, previous_nav_date: D2 });
    expect(await get(db, "DELTA")).toMatchObject({ status: "actif", first_seen_on: D3 });
    expect(await get(db, "BETA")).toMatchObject({ status: "sorti" });
  });

  it("un bulletin plus ancien complète l'historique sans modifier les fiches", async ({ skip }) => {
    if (otherFunds) skip();
    const { data } = await db.rpc("import_boc_funds", {
      p_session: D1,
      p_funds: [
        fund("ALPHA", [
          { date: "2020-01-31", nav: 1490 },
          { date: D1, nav: 1499 },
        ], { manager: "ANCIEN NOM" }),
        fund("EPSILON", [{ date: D1, nav: 500 }]),
      ] as Json,
    });
    expect(data).toMatchObject({ latest: false, new: [], retired: [] });
    const alpha = await get(db, "ALPHA");
    // Nom de la SGO et dernières VL inchangés ; la VL du 3 février publiée le 4 n'est pas remplacée
    expect(alpha).toMatchObject({ manager_name: "TEST GESTION SA", nav: 1530 });
    const { data: navs } = await db.from("fund_navs").select("nav_date, nav").eq("fund_id", alpha.id).order("nav_date");
    expect(navs).toEqual([
      { nav_date: "2020-01-31", nav: 1490 },
      { nav_date: D1, nav: 1500 },
      { nav_date: D2, nav: 1516 },
      { nav_date: D3, nav: 1530 },
    ]);
    // Fonds vu seulement dans un ancien bulletin : consultable, mais pas dans la liste
    expect(await get(db, "EPSILON")).toMatchObject({ status: "sorti", first_seen_on: D1 });
  });

  it("rattache les actualités qui citent un fonds", async ({ skip }) => {
    if (otherFunds) skip();
    const since = new Date(Date.now() - 1000).toISOString();
    const { error } = await db.from("news_articles").insert([
      { title: "FCP TSTOPCVM Alpha : changement de dépositaire", category: "actualites_brvm", source_name: "AMF-UMOA", original_url: "https://exemple.test/tstopcvm-alpha", summary: "Avis de test.", published_at: new Date().toISOString(), status: "publie" },
      { title: "TSTOPCVM : assemblée générale", category: "actualites_brvm", source_name: "BRVM", original_url: "https://exemple.test/tstopcvm-ag", summary: "Avis de test.", published_at: new Date().toISOString(), status: "publie" },
    ]);
    expect(error).toBeNull();
    expect(await linkFundNews(db, { since })).toBe(1);
    await linkFundNews(db, { since });
    const { data } = await db.from("fund_news").select("funds!inner(name_key), news_articles!inner(title)").like("funds.name_key", "FCP TSTOPCVM %");
    expect(data).toEqual([{ funds: { name_key: "FCP TSTOPCVM ALPHA" }, news_articles: { title: "FCP TSTOPCVM Alpha : changement de dépositaire" } }]);
  });

  it("lecture pour tous, écriture réservée au serveur", async () => {
    const anon = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    for (const table of ["funds", "fund_navs", "fund_news"] as const) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error).toBeNull();
    }
    const { error: rpcError } = await anon.rpc("import_boc_funds", { p_session: D1, p_funds: [fund("ZETA", [])] as Json });
    expect(rpcError?.code).toBe("42501");
    const { error: insertError } = await anon.from("funds").insert({ name_key: "FCP TSTOPCVM ZETA", slug: "fcp-tstopcvm-zeta", name: "Test", last_seen_on: D1 });
    expect(insertError).not.toBeNull();

    const email = `opcvm-${Date.now()}@exemple.test`;
    const password = `Opcvm-${Date.now()}-Test`;
    const { data: created } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Test OPCVM" } });
    try {
      const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
      await member.auth.signInWithPassword({ email, password });
      const { error: memberRpc } = await member.rpc("import_boc_funds", { p_session: D1, p_funds: [fund("ZETA", [])] as Json });
      expect(memberRpc?.code).toBe("42501");
      const { error: memberUpdate, count } = await member.from("funds").update({ nav: 1 }, { count: "exact" }).like("name_key", "FCP TSTOPCVM %");
      expect(memberUpdate !== null || count === 0).toBe(true);
      const { error: navInsert } = await member.from("fund_navs").insert({ fund_id: "00000000-0000-0000-0000-000000000000", nav_date: D1, nav: 1, session_date: D1 });
      expect(navInsert).not.toBeNull();
    } finally {
      if (created.user) await db.auth.admin.deleteUser(created.user.id);
    }
  });
});
