/**
 * Rattrapage des ventes de la boutique par son API, contre la base Supabase LOCALE.
 * L'API Chariow est simulée (aucun appel réseau) ; les ventes sont des identifiants de TEST
 * (sal_TEST…), supprimés à la fin. Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { syncStoreSales } from "@/server/jobs/store-sync";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const EBOOK = "prd_zdl29x";
const run = `${Date.now()}`;
let n = 0;
const saleId = () => `sal_TEST${run}r${++n}`;

describe.skipIf(!isLocal || !secretKey)("Rattrapage des ventes par l'API (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userIds: string[] = [];
  const startedAt = new Date().toISOString();
  const fetchMock = vi.fn();

  beforeAll(() => {
    const realFetch = globalThis.fetch;
    vi.stubEnv("CHARIOW_API_KEY", "sk_test_cle_factice");
    // Seule l'API de la boutique est simulée ; la base locale reste appelée normalement
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      String(input instanceof Request ? input.url : input).startsWith("https://api.chariow.com/") ? fetchMock(input, init) : realFetch(input, init),
    );
  });
  afterEach(() => fetchMock.mockReset());
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await db.from("store_pulse_deliveries").delete().eq("event", "rattrapage_api").gte("received_at", startedAt);
    await db.from("store_purchases").delete().like("sale_id", `sal_TEST${run}%`);
    await db.from("payments").delete().like("provider_reference", `sal_TEST${run}%`);
    for (const id of userIds) await db.auth.admin.deleteUser(id);
  });

  async function newUser(label: string) {
    const email = `${label}-${run}-${n++}@exemple.test`;
    const { data, error } = await db.auth.admin.createUser({ email, password: `Rattrapage-${run}-Test`, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("création impossible");
    userIds.push(data.user.id);
    return { id: data.user.id, email };
  }

  const sale = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    status: "completed",
    amount: { value: 5000, currency: "xaf" },
    product: { id: EBOOK },
    customer: { email: null },
    completed_at: new Date().toISOString(),
    ...over,
  });
  /** La boutique renvoie ces ventes sur une seule page */
  const shopReturns = (sales: unknown[]) => fetchMock.mockImplementation(async () => Response.json({ data: sales, meta: { current_page: 1, last_page: 1 } }));

  it("enregistre les ventes non notifiées, active le compte existant, ignore le reste", async () => {
    const buyer = await newUser("rattrapage-acheteur");
    const known = saleId();
    // Vente déjà notifiée par la boutique
    expect((await db.rpc("record_store_sale", { p_sale_id: known, p_product_id: EBOOK, p_email: "" })).data).toBe("en_attente_code");

    const forBuyer = saleId();
    const noAccount = saleId();
    const unpaid = saleId();
    const otherProduct = saleId();
    shopReturns([
      sale(forBuyer, { customer: { email: buyer.email.toUpperCase() } }),
      sale(noAccount, { customer: { email: `personne-${run}@exemple.test` } }),
      sale(known),
      sale(unpaid, { status: "awaiting_payment" }),
      sale(otherProduct, { product: { id: "prd_autre_produit" } }),
    ]);

    const res = await syncStoreSales(db);
    expect(res).toMatchObject({ status: "ok", read: 5, matching: 3, recorded: 2, activated: 1, waiting: 1, errors: 0 });

    const { data: rows } = await db.from("store_purchases").select("sale_id, source, user_id, customer_email").in("sale_id", [forBuyer, noAccount, known, unpaid, otherProduct]);
    const bySale = Object.fromEntries((rows ?? []).map((r) => [r.sale_id, r]));
    expect(bySale[forBuyer]).toMatchObject({ source: "api_boutique", user_id: buyer.id, customer_email: buyer.email });
    expect(bySale[noAccount]).toMatchObject({ source: "api_boutique", user_id: null });
    expect(bySale[known]).toMatchObject({ source: "notification_boutique" });
    expect(bySale[unpaid]).toBeUndefined();
    expect(bySale[otherProduct]).toBeUndefined();

    // Paiement noté comme vérifié par l'API, accès Premium de 12 mois
    const { data: payment } = await db.from("payments").select("status, confirmed_via, metadata").eq("provider_reference", forBuyer).single();
    expect(payment).toMatchObject({ status: "reussi", confirmed_via: "api_verifiee" });
    expect((payment!.metadata as { source?: string }).source).toBe("api_boutique");
    const { data: subs } = await db.from("subscriptions").select("status, subscription_plans(code)").eq("user_id", buyer.id).eq("status", "active");
    expect(subs?.map((s) => s.subscription_plans?.code)).toEqual(["premium"]);

    // Journal : chaque vente enregistrée et le bilan
    const { data: log } = await db.from("store_pulse_deliveries").select("result, sale_id, verification").eq("event", "rattrapage_api").gte("received_at", startedAt);
    expect(log?.map((l) => l.result).sort()).toEqual(["active", "bilan : 2 nouvelle(s)", "en_attente_code"]);
    expect(log?.every((l) => l.verification === "api_boutique")).toBe(true);

    // Second passage : rien de nouveau, rien d'activé deux fois
    expect(await syncStoreSales(db, { quiet: true })).toMatchObject({ status: "ok", recorded: 0, activated: 0 });
    const { count } = await db.from("store_pulse_deliveries").select("id", { count: "exact", head: true }).eq("event", "rattrapage_api").gte("received_at", startedAt);
    expect(count).toBe(3);
  });

  it("refus de la boutique : signalé, et noté une seule fois en mode discret", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockImplementation(async () => new Response("<html>Just a moment...</html>", { status: 403, headers: { "content-type": "text/html", server: "cloudflare" } }));
    const res = await syncStoreSales(db, { quiet: true });
    expect(res).toMatchObject({ status: "refusee", httpStatus: 403 });
    await syncStoreSales(db, { quiet: true });
    const { data: log } = await db.from("store_pulse_deliveries").select("result, detail").eq("event", "rattrapage_api").eq("result", "acces_refuse").gte("received_at", startedAt);
    expect(log).toHaveLength(1);
    expect(log![0].detail).toContain("HTTP 403");
    vi.mocked(console.error).mockRestore();
  });

  it("l'origine d'une vente est contrôlée en base", async () => {
    const { error } = await db.rpc("record_store_sale", { p_sale_id: saleId(), p_product_id: EBOOK, p_email: "", p_source: "code_membre" });
    expect(error?.code).toBe("22023");
  });
});
