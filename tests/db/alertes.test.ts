/**
 * Alertes de cours, contre la base Supabase LOCALE :
 * - chacun ne voit, ne crée et ne supprime que ses alertes, sans pouvoir les marquer déclenchées ;
 * - la base fixe la séance et le cours de référence, et limite à 30 alertes actives ;
 * - le contrôle après import ne déclenche qu'une fois, sur une séance postérieure à la création.
 * Les cotations « réelles » insérées ici sont des valeurs de test, supprimées à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { checkPriceAlerts } from "@/server/jobs/price-alerts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
type Db = SupabaseClient<Database>;

describe.skipIf(!isLocal || !publishableKey || !secretKey)("Alertes de cours (base locale)", () => {
  const service: Db = createClient<Database>(url, secretKey, options);
  const suffix = Math.random().toString(36).slice(2, 10);
  const members: { id: string; client: Db }[] = [];
  const insertedPrices: number[] = [];
  let securityId = "";
  let symbol = "";
  let sessionDate = "";

  async function member(label: string) {
    const email = `alerte-${label}-${suffix}@exemple.test`;
    const password = `Alerte-${suffix}-Test2026`;
    const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("compte de test");
    const client = createClient<Database>(url, publishableKey, options);
    await client.auth.signInWithPassword({ email, password });
    members.push({ id: data.user.id, client });
    return members.at(-1)!;
  }

  beforeAll(async () => {
    await member("a");
    await member("b");
    const { data: security } = await service.from("securities").select("id, symbol").order("symbol").limit(1).single();
    securityId = security!.id;
    symbol = security!.symbol;
    // Séance « réelle » de test, après toutes les séances existantes
    const { data: last } = await service.from("market_prices").select("price_date").order("price_date", { ascending: false }).limit(1).maybeSingle();
    const next = new Date(`${last?.price_date ?? "2026-12-01"}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 7);
    sessionDate = next.toISOString().slice(0, 10);
  });

  afterAll(async () => {
    if (insertedPrices.length) await service.from("market_prices").delete().in("id", insertedPrices);
    for (const m of members) await service.auth.admin.deleteUser(m.id);
  });

  it("chacun ne voit et ne supprime que ses alertes, sans pouvoir les marquer déclenchées", async () => {
    const [a, b] = members;
    const created = await a.client.from("price_alerts").insert({ security_id: securityId, kind: "au_dessus", threshold: 999999 }).select("id, user_id, created_session, reference_price").single();
    expect(created.error).toBeNull();
    expect(created.data!.user_id).toBe(a.id);
    // Séance et cours de référence fixés par la base (dernière cotation du titre)
    const { data: lastQuote } = await service.from("market_prices").select("price_date, close").eq("security_id", securityId).order("price_date", { ascending: false }).limit(1).maybeSingle();
    expect(created.data!.created_session).toBe(lastQuote?.price_date ?? null);

    expect((await b.client.from("price_alerts").select("id")).data).toEqual([]);
    expect((await b.client.from("price_alerts").delete({ count: "exact" }).eq("id", created.data!.id)).count ?? 0).toBe(0);
    // Pas d'écriture au nom d'un autre, pas d'alerte pré-déclenchée, pas de modification
    expect((await b.client.from("price_alerts").insert({ user_id: a.id, security_id: securityId, kind: "au_dessus", threshold: 5 })).error).not.toBeNull();
    expect((await a.client.from("price_alerts").insert({ security_id: securityId, kind: "au_dessus", threshold: 5, triggered_at: new Date().toISOString() })).error).not.toBeNull();
    const update = await a.client.from("price_alerts").update({ triggered_at: new Date().toISOString() }).eq("id", created.data!.id).select("id");
    expect(update.data ?? []).toEqual([]);
    // Variation hors bornes refusée par la base
    expect((await a.client.from("price_alerts").insert({ security_id: securityId, kind: "variation", threshold: 80 })).error?.code).toBe("23514");

    expect((await a.client.from("price_alerts").delete({ count: "exact" }).eq("id", created.data!.id)).count).toBe(1);
  });

  it("limite à 30 alertes actives par membre", async () => {
    const [, b] = members;
    const rows = Array.from({ length: 30 }, (_, i) => ({ security_id: securityId, kind: "au_dessus", threshold: 900000 + i }));
    for (const row of rows) expect((await b.client.from("price_alerts").insert(row)).error).toBeNull();
    const extra = await b.client.from("price_alerts").insert({ security_id: securityId, kind: "au_dessus", threshold: 5 });
    expect(extra.error?.message).toMatch(/30 alertes actives/);
    await service.from("price_alerts").delete().eq("user_id", b.id);
  });

  it("déclenche une seule fois, sur une séance publiée après la création", async () => {
    const [a] = members;
    const { data: alerts } = await a.client
      .from("price_alerts")
      .insert([
        { security_id: securityId, kind: "au_dessus", threshold: 1000 },
        { security_id: securityId, kind: "en_dessous", threshold: 500 },
        { security_id: securityId, kind: "variation", threshold: 5 },
      ])
      .select("id, kind");
    expect(alerts).toHaveLength(3);
    // Rien sur une séance déjà connue à la création
    const before = await checkPriceAlerts(service);
    expect(before.triggered ?? 0).toBe(0);

    const { data: price, error } = await service
      .from("market_prices")
      .insert({ security_id: securityId, price_date: sessionDate, close: 1050, change_pct: 6.2, volume: 10, traded_value: 10500, is_demo: false })
      .select("id")
      .single();
    expect(error).toBeNull();
    insertedPrices.push(price!.id);

    const run = await checkPriceAlerts(service);
    expect(run.session).toBe(sessionDate);
    expect(run.triggered).toBe(2);
    const { data: mine } = await a.client.from("price_alerts").select("kind, triggered_session, triggered_price").order("kind");
    expect(mine).toEqual([
      { kind: "au_dessus", triggered_session: sessionDate, triggered_price: 1050 },
      { kind: "en_dessous", triggered_session: null, triggered_price: null },
      { kind: "variation", triggered_session: sessionDate, triggered_price: 1050 },
    ]);
    const { data: notes } = await a.client.from("notifications").select("title, body, link").eq("kind", "alerte_cours");
    expect(notes).toHaveLength(2);
    expect(notes![0]).toMatchObject({ title: `Alerte de cours : ${symbol}`, link: `/marche/${symbol}` });
    expect(notes!.map((n) => n.body).join(" ")).toMatch(/au-dessus de votre seuil/);

    // Deuxième passage : aucune nouvelle notification
    const again = await checkPriceAlerts(service);
    expect(again.triggered ?? 0).toBe(0);
    expect((await a.client.from("notifications").select("id").eq("kind", "alerte_cours")).data).toHaveLength(2);
  });
});
