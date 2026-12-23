/**
 * Offre Essentiel (1 500 FCFA) contre la base Supabase LOCALE : activation par la boutique,
 * cumul avec Premium sans perte de jours, rappels et échéances.
 * Les ventes utilisées sont des identifiants de TEST (sal_TEST…), supprimés à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const EBOOK = "prd_zdl29x";
const ESSENTIEL = "prd_TESTessentiel";
const run = `${Date.now()}`;
let n = 0;
const saleId = () => `sal_TEST${run}e${++n}`;
const DAY = 864e5;

describe.skipIf(!isLocal || !secretKey)("Offre Essentiel (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userIds: string[] = [];
  let initial: { store_product_id: string | null; purchase_url: string | null; is_active: boolean } | null = null;

  async function newUser(label: string) {
    const email = `${label}-${run}-${n++}@exemple.test`;
    const password = `Essentiel-${run}-Test`;
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("création impossible");
    userIds.push(data.user.id);
    return { id: data.user.id, email, password };
  }

  async function signIn(u: { email: string; password: string }) {
    const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    await member.auth.signInWithPassword({ email: u.email, password: u.password });
    return member;
  }

  async function activeSubs(userId: string) {
    const { data } = await db
      .from("subscriptions")
      .select("id, starts_at, ends_at, subscription_plans(code)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("ends_at");
    return (data ?? []).map((s) => ({ code: s.subscription_plans?.code, starts: new Date(s.starts_at ?? 0).getTime(), ends: new Date(s.ends_at ?? 0).getTime(), id: s.id }));
  }

  const plusMonths = (from: number, months: number) => {
    const d = new Date(from);
    d.setMonth(d.getMonth() + months);
    return d.getTime();
  };
  /** Égalité à quelques secondes près (durée des appels) */
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(60_000);

  async function claim(userId: string, product: string) {
    const { error } = await db.rpc("claim_store_sale", { p_user_id: userId, p_sale_id: saleId(), p_product_id: product, p_email: "" });
    expect(error).toBeNull();
  }

  beforeAll(async () => {
    const { data } = await db.from("subscription_plans").select("store_product_id, purchase_url, is_active").eq("code", "essentiel").single();
    initial = data;
    await db
      .from("subscription_plans")
      .update({ store_product_id: ESSENTIEL, purchase_url: `https://digitalagency.mychariow.shop/${ESSENTIEL}`, is_active: true })
      .eq("code", "essentiel");
  });

  afterAll(async () => {
    if (initial) await db.from("subscription_plans").update(initial).eq("code", "essentiel");
    await db.from("store_purchases").delete().like("sale_id", `sal_TEST${run}%`);
    await db.from("payments").delete().like("provider_reference", `sal_TEST${run}%`);
    for (const id of userIds) await db.auth.admin.deleteUser(id);
  });

  it("l'offre existe à 1 500 FCFA pour 12 mois, entre Gratuit et Premium", async () => {
    const { data } = await db.from("subscription_plans").select("code, price_fcfa, billing_period, position").order("position");
    expect(data?.map((p) => p.code)).toEqual(["gratuit", "essentiel", "premium", "expert"]);
    expect(data?.find((p) => p.code === "essentiel")).toMatchObject({ price_fcfa: 1500, billing_period: "annuel" });
  });

  it("un achat Essentiel donne 12 mois d'assistant et de vidéos, sans Premium", async () => {
    const u = await newUser("essentiel");
    const member = await signIn(u);
    expect((await member.rpc("has_essentiel_access")).data).toBe(false);
    await claim(u.id, ESSENTIEL);
    const subs = await activeSubs(u.id);
    expect(subs).toHaveLength(1);
    expect(subs[0].code).toBe("essentiel");
    near(subs[0].ends, plusMonths(Date.now(), 12));
    expect((await member.rpc("has_essentiel_access")).data).toBe(true);
    expect((await member.rpc("has_premium_access")).data).toBe(false);
    const { data: purchase } = await db.from("store_purchases").select("plan_code").like("sale_id", `sal_TEST${run}%`).eq("user_id", u.id).single();
    expect(purchase?.plan_code).toBe("essentiel");
  });

  it("membre Premium qui achète l'Essentiel : Premium intact, l'Essentiel commence après", async () => {
    const u = await newUser("premium-puis-essentiel");
    await claim(u.id, EBOOK);
    const [premium] = await activeSubs(u.id);
    await claim(u.id, ESSENTIEL);
    const subs = await activeSubs(u.id);
    expect(subs.map((s) => s.code)).toEqual(["premium", "essentiel"]);
    expect(subs[0]).toEqual(premium);
    near(subs[1].starts, premium.ends);
    near(subs[1].ends, plusMonths(premium.ends, 12));
    const member = await signIn(u);
    expect((await member.rpc("has_premium_access")).data).toBe(true);
    expect((await member.rpc("has_essentiel_access")).data).toBe(true);
  });

  it("membre Essentiel qui passe à Premium : aucun jour Essentiel perdu", async () => {
    const u = await newUser("essentiel-puis-premium");
    await claim(u.id, ESSENTIEL);
    const [ess] = await activeSubs(u.id);
    // Trois mois déjà utilisés
    const usedStart = Date.now() - 90 * DAY;
    await db.from("subscriptions").update({ starts_at: new Date(usedStart).toISOString(), ends_at: new Date(plusMonths(usedStart, 12)).toISOString() }).eq("id", ess.id);
    const remaining = plusMonths(usedStart, 12) - Date.now();

    await claim(u.id, EBOOK);
    const subs = await activeSubs(u.id);
    expect(subs.map((s) => s.code)).toEqual(["premium", "essentiel"]);
    near(subs[0].ends, plusMonths(Date.now(), 12));
    near(subs[1].starts, subs[0].ends);
    near(subs[1].ends, subs[0].ends + remaining);

    // L'administration affiche l'accès le plus élevé
    const admin = await newUser("admin-essentiel");
    await db.from("profiles").update({ role: "administrateur" }).eq("id", admin.id);
    const adminClient = await signIn(admin);
    const { data: list } = await adminClient.rpc("admin_list_users", { p_search: u.email });
    expect(list?.[0]?.plan_name).toBe("Premium + e-book");
  });

  it("l'administrateur peut accorder l'Essentiel, et un membre peut le demander avec un code", async () => {
    const admin = await newUser("admin-accorde");
    await db.from("profiles").update({ role: "administrateur" }).eq("id", admin.id);
    const adminClient = await signIn(admin);
    const u = await newUser("accorde");
    expect((await adminClient.rpc("admin_grant_subscription", { p_user_id: u.id, p_plan_code: "essentiel", p_months: 3 })).error).toBeNull();
    const subs = await activeSubs(u.id);
    expect(subs.map((s) => s.code)).toEqual(["essentiel"]);
    near(subs[0].ends, plusMonths(Date.now(), 3));

    const v = await newUser("demande");
    const member = await signIn(v);
    expect((await member.rpc("request_subscription", { p_plan_code: "essentiel", p_method: "lien_externe", p_reference: saleId() })).error).toBeNull();
    const { data: req } = await db.from("subscriptions").select("id").eq("user_id", v.id).eq("status", "en_attente").single();
    expect((await adminClient.rpc("admin_review_subscription", { p_subscription_id: req!.id, p_approve: true, p_months: 12 })).error).toBeNull();
    expect((await activeSubs(v.id)).map((s) => s.code)).toEqual(["essentiel"]);
  });

  it("fin de Premium avec l'Essentiel ensuite : le membre est quand même prévenu", async () => {
    const u = await newUser("rappel");
    const { data: plans } = await db.from("subscription_plans").select("id, code").in("code", ["premium", "essentiel"]);
    const id = (code: string) => plans!.find((p) => p.code === code)!.id;
    const premiumEnd = Date.now() + 20 * DAY;
    const { data: premium } = await db
      .from("subscriptions")
      .insert({ user_id: u.id, plan_id: id("premium"), status: "active", starts_at: new Date(Date.now() - 300 * DAY).toISOString(), ends_at: new Date(premiumEnd).toISOString(), source: "validation_admin" })
      .select("id")
      .single();
    await db.from("subscriptions").insert({ user_id: u.id, plan_id: id("essentiel"), status: "active", starts_at: new Date(premiumEnd).toISOString(), ends_at: new Date(premiumEnd + 365 * DAY).toISOString(), source: "validation_admin" });

    const mine = async () => ((await db.rpc("subscription_reminders")).data ?? []).filter((r) => r.user_id === u.id).map((r) => `${r.plan_name} ${r.stage}`);
    expect(await mine()).toEqual(["Premium + e-book 30"]);

    await db.from("subscriptions").update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq("id", premium!.id);
    const { data: expired } = await db.rpc("expire_subscriptions");
    expect(expired?.filter((e) => e.user_id === u.id).map((e) => e.plan_name)).toEqual(["Premium + e-book"]);
    expect((await activeSubs(u.id)).map((s) => s.code)).toEqual(["essentiel"]);
  });
});
