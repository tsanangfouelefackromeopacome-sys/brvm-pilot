/**
 * Mode « Entraînement » (argent fictif), contre la base Supabase LOCALE :
 * - chacun ne voit et ne supprime que ses portefeuilles d'entraînement, 3 au maximum, SGI avec grille obligatoire ;
 * - un ordre ne passe que par la fonction place_training_order : cours officiel de la dernière séance du BOC,
 *   frais identiques à computeFees avec la grille de la SGI, liquidités et quantités contrôlées, divisions d'actions prises en compte ;
 * - aucune écriture directe dans les ordres, aucun ordre sur le portefeuille d'un autre.
 * La SGI, la grille, les séances et les cotations insérées ici sont des valeurs de test, supprimées à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { computeFees } from "@/lib/finance/fees";
import { BROKER_TARIFF_COLUMNS, officialTariffFromRow } from "@/lib/finance/sgi-grid";
import type { Database } from "@/lib/supabase/database.types";
import { SGI_TYPE_LABEL } from "@/server/queries/sgi-tariffs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
type Db = SupabaseClient<Database>;

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

describe.skipIf(!isLocal || !publishableKey || !secretKey)("Mode Entraînement (base locale)", () => {
  const service: Db = createClient<Database>(url, secretKey, options);
  const suffix = Math.random().toString(36).slice(2, 10);
  const members: { id: string; client: Db }[] = [];
  const insertedPrices: number[] = [];
  const insertedSessions: string[] = [];
  let splitId = "";
  let brokerId = "";
  let noTariffBrokerId = "";
  let securityId = "";
  let suspendedId = "";
  let session1 = "";
  let session2 = "";

  async function member(label: string) {
    const email = `entrainement-${label}-${suffix}@exemple.test`;
    const password = `Entraine-${suffix}-Test2026`;
    const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("compte de test");
    const client = createClient<Database>(url, publishableKey, options);
    await client.auth.signInWithPassword({ email, password });
    members.push({ id: data.user.id, client });
    return members.at(-1)!;
  }

  async function session(date: string, rows: { security_id: string; close: number; suspended?: boolean }[]) {
    const s = await service.from("market_sessions").insert({ session_date: date, boc_number: 990000 + insertedSessions.length, source_url: "https://www.brvm.org/fr/test-entrainement" });
    if (s.error) throw s.error;
    insertedSessions.push(date);
    const p = await service
      .from("market_prices")
      .insert(rows.map((r) => ({ ...r, suspended: r.suspended ?? false, price_date: date, volume: 10, traded_value: r.close * 10, is_demo: false })))
      .select("id");
    if (p.error) throw p.error;
    insertedPrices.push(...p.data.map((x) => x.id));
  }

  beforeAll(async () => {
    await member("a");
    await member("b");
    const actors = await service
      .from("market_actors")
      .insert([
        { name: `SGI TEST ${suffix}`, type_label: SGI_TYPE_LABEL, amf_id: 900000 + Math.floor(Math.random() * 90000) },
        { name: `SGI SANS GRILLE ${suffix}`, type_label: SGI_TYPE_LABEL, amf_id: 990000 + Math.floor(Math.random() * 9000) },
      ])
      .select("id, name");
    if (actors.error) throw actors.error;
    brokerId = actors.data.find((x) => x.name.startsWith("SGI TEST"))!.id;
    noTariffBrokerId = actors.data.find((x) => x.name.startsWith("SGI SANS"))!.id;
    // Courtage 1,2 % (minimum 1 500), taxe 18 %, commissions BRVM et DC/BR en plus
    const tariff = await service.from("broker_tariffs").insert({
      market_actor_id: brokerId,
      buy_commission_pct: 1.2,
      sell_commission_pct: 1.3,
      min_commission: 1500,
      tax_pct: 18,
      market_fees_included: false,
      source_label: "Grille de test",
    });
    if (tariff.error) throw tariff.error;

    const { data: securities } = await service.from("securities").select("id").order("symbol").limit(2);
    securityId = securities![0].id;
    suspendedId = securities![1].id;
    const { data: last } = await service.from("market_prices").select("price_date").order("price_date", { ascending: false }).limit(1).maybeSingle();
    session1 = addDays(last?.price_date ?? "2026-12-01", 7);
    session2 = addDays(session1, 7);
    await session(session1, [
      { security_id: securityId, close: 1000 },
      { security_id: suspendedId, close: 2000, suspended: true },
    ]);
  });

  afterAll(async () => {
    for (const m of members) await service.auth.admin.deleteUser(m.id);
    if (splitId) await service.from("stock_splits").delete().eq("id", splitId);
    if (insertedPrices.length) await service.from("market_prices").delete().in("id", insertedPrices);
    if (insertedSessions.length) await service.from("market_sessions").delete().in("session_date", insertedSessions);
    if (brokerId) await service.from("broker_tariffs").delete().eq("market_actor_id", brokerId);
    await service.from("market_actors").delete().in("id", [brokerId, noTariffBrokerId].filter(Boolean));
  });

  it("ouvre au plus 3 portefeuilles, avec une SGI dont la grille est connue, visibles par leur seul propriétaire", async () => {
    const [a, b] = members;
    const first = await a.client.from("training_portfolios").insert({ name: "  Entraînement  ", starting_cash: 200000, broker_actor_id: brokerId }).select("id, name, user_id").single();
    expect(first.error).toBeNull();
    expect(first.data!.user_id).toBe(a.id);
    expect(first.data!.name).toBe("Entraînement");

    // Même nom, capital hors bornes, SGI sans grille : refusés
    expect((await a.client.from("training_portfolios").insert({ name: "Entraînement", starting_cash: 200000, broker_actor_id: brokerId })).error?.code).toBe("23505");
    expect((await a.client.from("training_portfolios").insert({ name: "Trop petit", starting_cash: 1000, broker_actor_id: brokerId })).error?.code).toBe("23514");
    const noTariff = await a.client.from("training_portfolios").insert({ name: "Sans grille", starting_cash: 200000, broker_actor_id: noTariffBrokerId });
    expect(noTariff.error?.message).toMatch(/grille tarifaire/);

    expect((await a.client.from("training_portfolios").insert({ name: "Deux", starting_cash: 500000, broker_actor_id: brokerId })).error).toBeNull();
    expect((await a.client.from("training_portfolios").insert({ name: "Trois", starting_cash: 500000, broker_actor_id: brokerId })).error).toBeNull();
    const fourth = await a.client.from("training_portfolios").insert({ name: "Quatre", starting_cash: 500000, broker_actor_id: brokerId });
    expect(fourth.error?.message).toMatch(/déjà 3 portefeuilles/);

    // L'autre membre ne voit rien, ne supprime rien et ne crée rien au nom de A
    expect((await b.client.from("training_portfolios").select("id")).data).toEqual([]);
    expect((await b.client.from("training_portfolios").delete({ count: "exact" }).eq("id", first.data!.id)).count ?? 0).toBe(0);
    expect((await b.client.from("training_portfolios").insert({ user_id: a.id, name: "Intrus", starting_cash: 200000, broker_actor_id: brokerId })).error).not.toBeNull();
    // Pas de modification du capital après coup
    const update = await a.client.from("training_portfolios").update({ starting_cash: 50000000 }).eq("id", first.data!.id).select("id");
    expect(update.data ?? []).toEqual([]);

    await a.client.from("training_portfolios").delete().in("name", ["Deux", "Trois"]);
  });

  it("exécute les ordres au cours officiel avec les frais de la grille, contrôle liquidités et quantités", async () => {
    const [a, b] = members;
    const { data: pf } = await a.client.from("training_portfolios").select("id").eq("name", "Entraînement").single();
    const { data: row } = await service.from("broker_tariffs").select(BROKER_TARIFF_COLUMNS).eq("market_actor_id", brokerId).single();
    const schedule = officialTariffFromRow(row!).schedule;
    const order = (client: Db, side: "achat" | "vente", quantity: number, security = securityId) =>
      client.rpc("place_training_order", { p_portfolio: pf!.id, p_security: security, p_side: side, p_quantity: quantity });

    // Achat de 100 à 1 000 : courtage au minimum (1 500) + taxe 18 % + BRVM 0,2 % + DC/BR 0,1 %
    const buy = await order(a.client, "achat", 100);
    expect(buy.error).toBeNull();
    expect(buy.data!.session_date).toBe(session1);
    expect(Number(buy.data!.unit_price)).toBe(1000);
    expect(Number(buy.data!.fees)).toBe(computeFees("achat", 100000, schedule)!.total);
    expect(Number(buy.data!.fees)).toBe(2070);

    // Liquidités : 200 000 − 102 070 = 97 930 ; un achat de 100 de plus est refusé
    expect((await order(a.client, "achat", 100)).error?.message).toMatch(/Liquidités fictives insuffisantes/);
    // Vente au-delà de la quantité détenue, titre suspendu, quantité nulle : refusés
    expect((await order(a.client, "vente", 101)).error?.message).toMatch(/ne détenez que 100/);
    expect((await order(a.client, "achat", 1, suspendedId)).error?.message).toMatch(/suspendue/);
    expect((await order(a.client, "achat", 0)).error).not.toBeNull();

    // Personne d'autre ne passe d'ordre sur ce portefeuille, ni n'écrit directement un ordre
    expect((await order(b.client, "achat", 1)).error).not.toBeNull();
    expect((await b.client.from("training_orders").select("id")).data).toEqual([]);
    const direct = await a.client.from("training_orders").insert({ user_id: a.id, portfolio_id: pf!.id, security_id: securityId, side: "achat", session_date: session1, quantity: 1, unit_price: 1, fees: 0 });
    expect(direct.error).not.toBeNull();

    // Division 2 pour 1 puis nouvelle séance à 500 : 200 actions détenues, vendues au nouveau cours
    const split = await service.from("stock_splits").insert({ security_id: securityId, split_date: addDays(session1, 3), new_shares: 2, old_shares: 1, parity: "2 pour 1" }).select("id").single();
    expect(split.error).toBeNull();
    splitId = split.data!.id;
    await session(session2, [{ security_id: securityId, close: 500 }]);
    const sell = await order(a.client, "vente", 150);
    expect(sell.error).toBeNull();
    expect(sell.data!.session_date).toBe(session2);
    expect(Number(sell.data!.fees)).toBe(computeFees("vente", 75000, schedule)!.total);
    expect((await order(a.client, "vente", 51)).error?.message).toMatch(/ne détenez que 50/);

    // Supprimer le portefeuille supprime ses ordres
    expect((await a.client.from("training_orders").select("id")).data).toHaveLength(2);
    expect((await a.client.from("training_portfolios").delete({ count: "exact" }).eq("id", pf!.id)).count).toBe(1);
    expect((await service.from("training_orders").select("id").eq("portfolio_id", pf!.id)).data).toEqual([]);
  });
});
