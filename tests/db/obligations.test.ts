/**
 * Obligations : import depuis le BOC, page « Cours obligations » de brvm.org, droits d'accès.
 * Contre la base Supabase LOCALE, avec des valeurs de TEST (codes TSTOB.*, séances de 2020),
 * supprimées à la fin. Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database, Json } from "@/lib/supabase/database.types";
import { linkBondNews } from "@/server/jobs/bonds";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const D1 = "2020-01-06";
const D2 = "2020-01-07";
const D3 = "2020-01-08";
const bond = (symbol: string, extra: Record<string, unknown> = {}) => ({
  symbol,
  name: `TEST ${symbol} 6,00% 2020-2027`,
  family: "classique",
  issuer_type: "etat",
  coupon_rate: 6,
  start_year: 2020,
  end_year: 2027,
  nominal_value: 10000,
  previous_price: 10000,
  price: null,
  reference_price: 10000,
  volume: 0,
  traded_value: 0,
  accrued_coupon: 12.5,
  periodicity: "S",
  next_coupon_amount: 300,
  next_coupon_date: "2020-06-30",
  amortization: "IF",
  ex_coupon: false,
  suspended: false,
  ...extra,
});

describe.skipIf(!isLocal || !secretKey)("Obligations (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Les règles « première séance » et « sortie de la cote » supposent une base sans autres obligations
  let otherBonds = 0;

  beforeAll(async () => {
    const { count } = await db.from("bonds").select("id", { count: "exact", head: true }).not("symbol", "like", "TSTOB.%");
    otherBonds = count ?? 0;
    await db.from("market_sessions").upsert([D1, D2].map((d) => ({ session_date: d, source_url: `https://www.brvm.org/sites/default/files/boc_${d.replaceAll("-", "")}.pdf` })));
  });

  afterAll(async () => {
    await db.from("news_articles").delete().like("original_url", "https://exemple.test/tstob-%");
    await db.from("bonds").delete().like("symbol", "TSTOB.%");
    await db.from("market_sessions").delete().in("session_date", [D1, D2]);
  });

  it("première séance : liste de départ sans « nouvelle cotation », première cotation annoncée", async ({ skip }) => {
    if (otherBonds) skip();
    const { data, error } = await db.rpc("import_boc_bonds", {
      p_session: D1,
      p_bonds: [bond("TSTOB.O1", { price: 10100, volume: 5, traded_value: 50500, reference_price: 10100 }), bond("TSTOB.O2")] as Json,
      p_listings: [{ symbol: "TSTOB.O3", name: "TEST TSTOB.O3 7% 2020-2030", coupon_rate: 7, start_year: 2020, end_year: 2030, listing_date: D2 }] as Json,
      p_complete: true,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ bonds: 2, initial: true, latest: true, new: [], retired: [], announced: ["TSTOB.O3"] });

    const { data: rows } = await db.from("bonds").select("symbol, status, first_seen_on, reference_price, reference_source, last_traded_on, announced_listing_date").like("symbol", "TSTOB.%").order("symbol");
    expect(rows).toEqual([
      { symbol: "TSTOB.O1", status: "cotee", first_seen_on: null, reference_price: 10100, reference_source: "boc", last_traded_on: D1, announced_listing_date: null },
      { symbol: "TSTOB.O2", status: "cotee", first_seen_on: null, reference_price: 10000, reference_source: "boc", last_traded_on: null, announced_listing_date: null },
      { symbol: "TSTOB.O3", status: "annoncee", first_seen_on: null, reference_price: null, reference_source: null, last_traded_on: null, announced_listing_date: D2 },
    ]);
    const { data: s } = await db.from("market_sessions").select("bond_lines, bond_status").eq("session_date", D1).single();
    expect(s).toEqual({ bond_lines: 2, bond_status: "ok" });
  });

  it("séance suivante : nouvelle cotation et sortie de la cote", async ({ skip }) => {
    if (otherBonds) skip();
    const { data, error } = await db.rpc("import_boc_bonds", {
      p_session: D2,
      p_bonds: [bond("TSTOB.O1", { reference_price: 10200, previous_price: 10100 }), bond("TSTOB.O3", { price: 10000, volume: 100, traded_value: 1000000 })] as Json,
      p_listings: [] as Json,
      p_complete: true,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ initial: false, latest: true, new: ["TSTOB.O3"], retired: ["TSTOB.O2"] });
    const { data: rows } = await db.from("bonds").select("symbol, status, first_seen_on, reference_price").like("symbol", "TSTOB.%").order("symbol");
    expect(rows).toEqual([
      { symbol: "TSTOB.O1", status: "cotee", first_seen_on: null, reference_price: 10200 },
      { symbol: "TSTOB.O2", status: "sortie", first_seen_on: null, reference_price: 10000 },
      { symbol: "TSTOB.O3", status: "cotee", first_seen_on: D2, reference_price: 10000 },
    ]);
  });

  it("un bulletin plus ancien complète l'historique sans modifier les fiches", async ({ skip }) => {
    if (otherBonds) skip();
    const { data } = await db.rpc("import_boc_bonds", { p_session: D1, p_bonds: [bond("TSTOB.O1", { reference_price: 9000 })] as Json, p_complete: true });
    expect(data).toMatchObject({ latest: false, retired: [] });
    const { data: b } = await db.from("bonds").select("id, reference_price, reference_on").eq("symbol", "TSTOB.O1").single();
    expect(b).toMatchObject({ reference_price: 10200, reference_on: D2 });
    const { data: q } = await db.from("bond_quotes").select("session_date, reference_price").eq("bond_id", b!.id).order("session_date");
    expect(q).toEqual([
      { session_date: D1, reference_price: 9000 },
      { session_date: D2, reference_price: 10200 },
    ]);
  });

  it("page brvm.org : jamais à la place du BOC pour la même séance, ajoute une obligation tout juste émise", async ({ skip }) => {
    if (otherBonds) skip();
    const row = (symbol: string, extra: Record<string, unknown> = {}) => ({
      symbol,
      name: `TEST ${symbol} 6,00% 2020-2027 NOM COMPLET`,
      issue_date: "2019-12-02",
      maturity_date: null,
      price: 9999,
      accrued_coupon: 13,
      last_coupon_date: "2019-12-31",
      last_coupon_amount: 300,
      coupon_rate: 6,
      start_year: 2020,
      end_year: 2027,
      ...extra,
    });
    // Même séance que le dernier BOC : le cours du bulletin reste
    const same = await db.rpc("sync_bonds_page", { p_date: D2, p_rows: [row("TSTOB.O1")] as Json });
    expect(same.error).toBeNull();
    let { data: b } = await db.from("bonds").select("name, reference_price, reference_source, issue_date, last_coupon_amount").eq("symbol", "TSTOB.O1").single();
    expect(b).toEqual({ name: "TEST TSTOB.O1 6,00% 2020-2027 NOM COMPLET", reference_price: 10200, reference_source: "boc", issue_date: "2019-12-02", last_coupon_amount: 300 });

    // Séance suivante, bulletin pas encore publié : cours de la page ; code inconnu récent ajouté, ancien ignoré
    const next = await db.rpc("sync_bonds_page", {
      p_date: D3,
      p_rows: [row("TSTOB.O1"), row("TSTOB.O9", { issue_date: D3, price: 10000 }), row("TSTOB.O8", { issue_date: "2012-05-02" })] as Json,
    });
    expect(next.data).toMatchObject({ new: ["TSTOB.O9"], initial: false });
    ({ data: b } = await db.from("bonds").select("name, reference_price, reference_source, issue_date, last_coupon_amount").eq("symbol", "TSTOB.O1").single());
    expect(b).toMatchObject({ reference_price: 9999, reference_source: "brvm" });
    const { data: added } = await db.from("bonds").select("symbol, status, first_seen_on").in("symbol", ["TSTOB.O8", "TSTOB.O9"]);
    expect(added).toEqual([{ symbol: "TSTOB.O9", status: "cotee", first_seen_on: D3 }]);

    // Bulletin de la séance précédente publié en retard : le cours plus récent de la page reste
    await db.rpc("import_boc_bonds", { p_session: D2, p_bonds: [bond("TSTOB.O1", { reference_price: 10200 })] as Json });
    ({ data: b } = await db.from("bonds").select("name, reference_price, reference_source, issue_date, last_coupon_amount").eq("symbol", "TSTOB.O1").single());
    expect(b).toMatchObject({ reference_price: 9999, reference_source: "brvm" });
  });

  it("rattache les avis qui citent une obligation", async ({ skip }) => {
    if (otherBonds) skip();
    const since = new Date(Date.now() - 1000).toISOString();
    const { error } = await db.from("news_articles").insert([
      { title: "TSTOB.O3 : Paiement des intérêts", category: "actualites_brvm", source_name: "BRVM", original_url: "https://exemple.test/tstob-o3", summary: "Avis de test.", published_at: new Date().toISOString(), status: "publie" },
      { title: "TSTOB : Assemblée générale", category: "actualites_brvm", source_name: "BRVM", original_url: "https://exemple.test/tstob-ag", summary: "Avis de test.", published_at: new Date().toISOString(), status: "publie" },
    ]);
    expect(error).toBeNull();
    expect(await linkBondNews(db, { since })).toBe(1);
    // Second passage : pas de doublon
    await linkBondNews(db, { since });
    const { data } = await db.from("bond_news").select("bonds!inner(symbol), news_articles!inner(title)").like("bonds.symbol", "TSTOB.%");
    expect(data).toEqual([{ bonds: { symbol: "TSTOB.O3" }, news_articles: { title: "TSTOB.O3 : Paiement des intérêts" } }]);
  });

  it("lecture pour tous, écriture réservée au serveur", async () => {
    const anon = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    const { error: readError } = await anon.from("bonds").select("symbol").limit(1);
    expect(readError).toBeNull();
    const { error: rpcError } = await anon.rpc("import_boc_bonds", { p_session: D1, p_bonds: [bond("TSTOB.O7")] as Json });
    expect(rpcError?.code).toBe("42501");
    const { error: pageError } = await anon.rpc("sync_bonds_page", { p_date: D1, p_rows: [] as Json });
    expect(pageError?.code).toBe("42501");
    const { error: insertError } = await anon.from("bonds").insert({ symbol: "TSTOB.O7", name: "Test" });
    expect(insertError).not.toBeNull();

    const email = `oblig-${Date.now()}@exemple.test`;
    const password = `Oblig-${Date.now()}-Test`;
    const { data: created } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Test obligations" } });
    try {
      const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
      await member.auth.signInWithPassword({ email, password });
      const { error: memberRpc } = await member.rpc("import_boc_bonds", { p_session: D1, p_bonds: [bond("TSTOB.O7")] as Json });
      expect(memberRpc?.code).toBe("42501");
      const { error: memberUpdate, count } = await member.from("bonds").update({ name: "Piraté" }, { count: "exact" }).like("symbol", "TSTOB.%");
      expect(memberUpdate !== null || count === 0).toBe(true);
      const { count: linked } = await member.from("bond_news").delete({ count: "exact" }).neq("bond_id", "00000000-0000-0000-0000-000000000000");
      expect(linked ?? 0).toBe(0);
    } finally {
      if (created.user) await db.auth.admin.deleteUser(created.user.id);
    }
  });
});
