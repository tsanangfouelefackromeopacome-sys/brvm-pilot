/**
 * Activation des achats de la boutique (Chariow), contre la base Supabase LOCALE.
 * Les ventes utilisées sont des identifiants de TEST (sal_TEST…), supprimés à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it, vi } from "vitest";
import { POST as pulseRoute } from "@/app/api/webhooks/chariow/route";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

const EBOOK = "prd_zdl29x";
const ACCOMPAGNEMENT = "prd_m9s4lf";
const run = `${Date.now()}`;
let n = 0;
const saleId = () => `sal_TEST${run}x${++n}`;

describe.skipIf(!isLocal || !secretKey)("Achats de la boutique (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const userIds: string[] = [];

  async function newUser(label: string, email = `${label}-${run}-${n++}@exemple.test`) {
    const password = `Boutique-${run}-Test`;
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("création impossible");
    userIds.push(data.user.id);
    return { id: data.user.id, email, password };
  }

  async function activeSubs(userId: string) {
    const { data } = await db.from("subscriptions").select("id, status, ends_at, source, subscription_plans(code)").eq("user_id", userId).eq("status", "active");
    return data ?? [];
  }

  afterAll(async () => {
    await db.from("store_pulse_deliveries").delete().gte("received_at", new Date(Date.now() - 10 * 60_000).toISOString());
    await db.from("store_purchases").delete().like("sale_id", `sal_TEST${run}%`);
    await db.from("payments").delete().like("provider_reference", `sal_TEST${run}%`);
    await db.from("payments").delete().like("provider_reference", `SALTEST${run}%`);
    for (const id of userIds) await db.auth.admin.deleteUser(id);
  });

  /** Fin d'accès attendue (12 mois après la date indiquée), à la journée près */
  const inMonths = (months: number, from = new Date()) => {
    const d = new Date(from);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().slice(0, 10);
  };

  async function signIn(u: { email: string; password: string }) {
    const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    await member.auth.signInWithPassword({ email: u.email, password: u.password });
    return member;
  }

  it("active Premium pour 12 mois avec le code d'une vente vérifiée", async () => {
    const u = await newUser("code");
    const sale = saleId();
    const args = { p_user_id: u.id, p_sale_id: sale, p_product_id: EBOOK, p_email: "Autre@Exemple.test", p_amount: 5000, p_currency: "xof", p_sold_at: "2026-12-10T10:00:00Z" };
    const first = await db.rpc("claim_store_sale", args);
    expect(first.error).toBeNull();
    expect(first.data).toBeTruthy();

    const subs = await activeSubs(u.id);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ source: "paiement_verifie", subscription_plans: { code: "premium" } });
    expect(subs[0].ends_at?.slice(0, 10)).toBe(inMonths(12));

    const { data: pay } = await db.from("payments").select("status, confirmed_via, amount_fcfa").eq("provider_reference", sale).single();
    expect(pay).toMatchObject({ status: "reussi", confirmed_via: "api_verifiee", amount_fcfa: 5000 });
    const { data: purchase } = await db.from("store_purchases").select("user_id, plan_code, customer_email, currency, source").eq("sale_id", sale).single();
    expect(purchase).toMatchObject({ user_id: u.id, plan_code: "premium", customer_email: "autre@exemple.test", currency: "XOF", source: "code_membre" });
    const { count: notifs } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", u.id).eq("link", "/profil/abonnement");
    expect(notifs).toBe(1);

    // Même code, même compte : sans effet (pas de second paiement)
    const again = await db.rpc("claim_store_sale", args);
    expect(again.error).toBeNull();
    expect(again.data).toBe(first.data);
    const { count: pays } = await db.from("payments").select("id", { count: "exact", head: true }).eq("provider_reference", sale);
    expect(pays).toBe(1);

    // Le membre a bien l'accès Premium (vérifié par la base)
    const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    await member.auth.signInWithPassword({ email: u.email, password: u.password });
    const { data: premium } = await member.rpc("has_premium_access");
    expect(premium).toBe(true);
  });

  it("une vente n'active qu'un seul compte", async () => {
    const a = await newUser("a");
    const b = await newUser("b");
    const sale = saleId();
    expect((await db.rpc("claim_store_sale", { p_user_id: a.id, p_sale_id: sale, p_product_id: EBOOK, p_email: "" })).error).toBeNull();
    const { error } = await db.rpc("claim_store_sale", { p_user_id: b.id, p_sale_id: sale, p_product_id: EBOOK, p_email: "" });
    expect(error?.code).toBe("23505");
    expect(await activeSubs(b.id)).toHaveLength(0);
  });

  it("refuse un produit qui ne correspond à aucune offre", async () => {
    const u = await newUser("produit");
    const { error } = await db.rpc("claim_store_sale", { p_user_id: u.id, p_sale_id: saleId(), p_product_id: "prd_inconnu", p_email: "" });
    expect(error?.code).toBe("P0002");
    const { data } = await db.rpc("record_store_sale", { p_sale_id: saleId(), p_product_id: "prd_inconnu", p_email: u.email });
    expect(data).toBe("produit_ignore");
  });

  it("notification de la boutique : active le compte de même adresse e-mail, une seule fois", async () => {
    const u = await newUser("notif");
    const sale = saleId();
    const first = await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: ACCOMPAGNEMENT, p_email: u.email.toUpperCase(), p_amount: 30000, p_currency: "XOF" });
    expect(first.data).toBe("active");
    const subs = await activeSubs(u.id);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ subscription_plans: { code: "expert" } });
    expect(subs[0].ends_at?.slice(0, 10)).toBe(inMonths(12));
    const again = await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: ACCOMPAGNEMENT, p_email: u.email });
    expect(again.data).toBe("deja_active");

    // Un nouvel achat (e-book) prolonge l'accès sans rétrograder l'Accompagnement
    const ebook = await db.rpc("record_store_sale", { p_sale_id: saleId(), p_product_id: EBOOK, p_email: u.email });
    expect(ebook.data).toBe("active");
    const after = await activeSubs(u.id);
    expect(after).toHaveLength(1);
    expect(after[0].subscription_plans?.code).toBe("expert");
    expect(after[0].ends_at?.slice(0, 10)).toBe(inMonths(24));
  });

  it("compte créé après l'achat : pas d'activation par l'adresse e-mail seule, le numéro de commande reste exigé", async () => {
    const email = `futur-${run}@exemple.test`;
    const sale = saleId();
    const { data } = await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: EBOOK, p_email: email, p_sold_at: "2026-12-10T10:00:00Z" });
    expect(data).toBe("en_attente_code");
    const { data: sansEmail } = await db.rpc("record_store_sale", { p_sale_id: saleId(), p_product_id: EBOOK, p_email: "" });
    expect(sansEmail).toBe("en_attente_code");

    // Quelqu'un crée un compte avec l'adresse de l'acheteur : aucun accès
    const u = await newUser("futur", email);
    expect(await activeSubs(u.id)).toHaveLength(0);
    // Une nouvelle notification de la même vente n'y change rien
    const { data: again } = await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: EBOOK, p_email: email, p_sold_at: "2026-12-10T10:00:00Z" });
    expect(again).toBe("en_attente_code");
    expect(await activeSubs(u.id)).toHaveLength(0);

    // Avec le numéro de commande (preuve d'achat), l'accès s'active
    expect((await db.rpc("claim_store_sale", { p_user_id: u.id, p_sale_id: sale, p_product_id: EBOOK, p_email: email })).error).toBeNull();
    expect((await activeSubs(u.id))[0]?.subscription_plans?.code).toBe("premium");

    // La suppression du compte reste possible ; l'achat redevient activable
    await db.auth.admin.deleteUser(u.id);
    userIds.splice(userIds.indexOf(u.id), 1);
    const { data: purchase } = await db.from("store_purchases").select("user_id").eq("sale_id", sale).single();
    expect(purchase?.user_id).toBeNull();
  });

  it("refuse ces opérations aux visiteurs et aux membres", async () => {
    const anon = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    const u = await newUser("intrus");
    const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    await member.auth.signInWithPassword({ email: u.email, password: u.password });

    for (const client of [anon, member]) {
      const claim = await client.rpc("claim_store_sale", { p_user_id: u.id, p_sale_id: saleId(), p_product_id: EBOOK, p_email: u.email });
      expect(claim.error?.code).toBe("42501");
      const record = await client.rpc("record_store_sale", { p_sale_id: saleId(), p_product_id: EBOOK, p_email: u.email });
      expect(record.error?.code).toBe("42501");
      const insert = await client.from("store_purchases").insert({ sale_id: saleId(), store_product_id: EBOOK, plan_code: "premium", source: "code_membre" });
      expect(insert.error).not.toBeNull();
      const { data: rows } = await client.from("store_purchases").select("id");
      expect(rows ?? []).toHaveLength(0);
    }
    expect(await activeSubs(u.id)).toHaveLength(0);
  });

  it("route de notification : signature vérifiée, puis activation du compte", async () => {
    const secret = "whsec_test_local";
    vi.stubEnv("CHARIOW_PULSE_SECRET", secret);
    vi.stubEnv("CHARIOW_API_KEY", "");
    try {
      const u = await newUser("pulse");
      const sale = saleId();
      const body = JSON.stringify({
        event: "successful.sale",
        // Vente faite après la création du compte
        sale: { id: sale, status: "completed", amount: { value: 5000, currency: "XOF" }, completed_at: new Date(Date.now() + 1000).toISOString() },
        product: { id: EBOOK, url: "https:\/\/boutique.test\/prd" },
        customer: { email: u.email },
      });
      const post = (signature: string | null, payload = body) =>
        pulseRoute(new Request("http://localhost/api/webhooks/chariow", { method: "POST", body: payload, headers: signature ? { "x-chariow-signature": signature } : {} }));
      const sign = (payload: string) => `sha256=${createHmac("sha256", secret).update(payload, "utf8").digest("hex")}`;

      expect((await post(null)).status).toBe(401);
      expect((await post(`sha256=${"0".repeat(64)}`)).status).toBe(401);
      expect((await post(sign(body), body.replace("5000", "50"))).status).toBe(401);
      expect(await activeSubs(u.id)).toHaveLength(0);

      const ok = await post(sign(body));
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({ ok: true, resultat: "active", verification: "signature_seule" });
      expect((await activeSubs(u.id))[0]?.subscription_plans?.code).toBe("premium");

      // Nouvelle tentative de la boutique : sans effet
      expect(await (await post(sign(body))).json()).toMatchObject({ resultat: "deja_active" });

      // Autres événements ignorés
      const abandoned = JSON.stringify({ event: "abandoned.sale", sale: { id: saleId() }, product: { id: EBOOK } });
      expect(await (await post(sign(abandoned), abandoned)).json()).toMatchObject({ ok: true, resultat: "evenement_ignore" });

      // Produit sans offre BRVM PILOT : rien à activer
      const autre = JSON.stringify({ event: "successful.sale", sale: { id: "sal_test-123" }, product: { id: "prd_test" } });
      expect(await (await post(sign(autre), autre)).json()).toMatchObject({ ok: true, resultat: "produit_ignore" });

      // Contenu inattendu (pas de produit) : accepté sans rien activer, sa forme est notée sans les valeurs
      const essai = JSON.stringify({ event: "successful.sale", sale: { id: "sal_test-456", status: "completed" }, customer: { email: "inconnu@exemple.test" } });
      const essaiRes = await post(sign(essai), essai);
      expect(essaiRes.status).toBe(200);
      expect(await essaiRes.json()).toMatchObject({ ok: true, resultat: "vente_illisible" });

      // Essai envoyé depuis le tableau de bord Chariow
      const testChariow = JSON.stringify({ event: "successful.sale", note: "This is a test pulse", sale: { id: "test_sale_abc", status: "completed" }, product: { id: "test_product_1" } });
      expect(await (await post(sign(testChariow), testChariow)).json()).toMatchObject({ ok: true, resultat: "vente_test" });

      // Journal : chaque notification signée est notée (jamais les autres)
      const { data: journal } = await db.from("store_pulse_deliveries").select("event, sale_id, result, verification, detail").gte("received_at", new Date(Date.now() - 60_000).toISOString()).order("received_at");
      expect(journal?.map((j) => j.result)).toEqual(["active", "deja_active", "evenement_ignore", "produit_ignore", "vente_illisible", "vente_test"]);
      expect(journal?.[0]).toMatchObject({ event: "successful.sale", sale_id: sale, verification: "signature_seule" });
      const illisible = journal?.find((j) => j.result === "vente_illisible");
      expect(illisible?.detail).toContain("customer:{email:texte}");
      expect(illisible?.detail).not.toContain("inconnu@");

      // Lecture du journal réservée aux administrateurs
      const member = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
      await member.auth.signInWithPassword({ email: u.email, password: u.password });
      const { data: vu } = await member.from("store_pulse_deliveries").select("id");
      expect(vu ?? []).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("numéro saisi avant la confirmation de la boutique : en attente, puis activé automatiquement", async () => {
    const u = await newUser("attente");
    const sale = saleId();
    const member = await signIn(u);
    // Le membre recopie le numéro tel que l'e-mail l'affiche (majuscules, sans séparateur)
    const shown = sale.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const { error } = await member.rpc("request_subscription", { p_plan_code: "premium", p_method: "lien_externe", p_reference: shown });
    expect(error).toBeNull();
    expect(await activeSubs(u.id)).toHaveLength(0);

    // Un autre compte ne peut plus utiliser ce numéro
    const intrus = await newUser("intrus-code");
    const other = await signIn(intrus);
    expect((await other.rpc("request_subscription", { p_plan_code: "premium", p_method: "lien_externe", p_reference: sale })).error?.code).toBe("BP001");
    expect((await db.rpc("claim_store_sale", { p_user_id: intrus.id, p_sale_id: sale, p_product_id: EBOOK, p_email: "" })).error?.code).toBe("23505");

    // La boutique notifie la vente (adresse d'achat différente) : accès activé pour 12 mois
    const { data } = await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: EBOOK, p_email: "achat-ailleurs@exemple.test", p_amount: 5000, p_currency: "XOF" });
    expect(data).toBe("active_par_code");
    const subs = await activeSubs(u.id);
    expect(subs).toHaveLength(1);
    expect(subs[0].ends_at?.slice(0, 10)).toBe(inMonths(12));
    const { data: pays } = await db.from("payments").select("status, confirmed_via").eq("user_id", u.id).order("created_at");
    expect(pays?.map((p) => p.status)).toEqual(["annule", "reussi"]);
    expect(pays?.[1].confirmed_via).toBe("webhook_verifie");
    const { count: pending } = await db.from("subscriptions").select("id", { count: "exact", head: true }).eq("user_id", u.id).eq("status", "en_attente");
    expect(pending).toBe(0);

    // Le même numéro ne peut plus servir, même au même compte
    expect((await member.rpc("request_subscription", { p_plan_code: "premium", p_method: "lien_externe", p_reference: sale })).error?.code).toBe("BP002");
    expect((await other.rpc("request_subscription", { p_plan_code: "premium", p_method: "lien_externe", p_reference: shown })).error?.code).toBe("BP001");
  });

  it("validation par l'administrateur : 1 à 12 mois, et le code reste lié à ce seul compte", async () => {
    const admin = await newUser("admin");
    expect((await db.from("profiles").update({ role: "administrateur" }).eq("id", admin.id)).error).toBeNull();
    const adminClient = await signIn(admin);
    const u = await newUser("valide");
    const member = await signIn(u);
    const sale = saleId();
    expect((await member.rpc("request_subscription", { p_plan_code: "premium", p_method: "lien_externe", p_reference: sale })).error).toBeNull();
    const { data: req } = await db.from("subscriptions").select("id").eq("user_id", u.id).eq("status", "en_attente").single();

    // Plus d'accès sans limite de durée, ni au-delà de 12 mois
    for (const months of [0, 13, 24]) {
      expect((await adminClient.rpc("admin_review_subscription", { p_subscription_id: req!.id, p_approve: true, p_months: months })).error?.code).toBe("22023");
      expect((await adminClient.rpc("admin_grant_subscription", { p_user_id: u.id, p_plan_code: "premium", p_months: months })).error?.code).toBe("22023");
    }
    expect((await adminClient.rpc("admin_review_subscription", { p_subscription_id: req!.id, p_approve: true, p_months: 6 })).error).toBeNull();
    const subs = await activeSubs(u.id);
    expect(subs[0].ends_at?.slice(0, 10)).toBe(inMonths(6));

    // La boutique notifie ensuite cette vente : rattachée à ce compte, sans double activation
    expect((await db.rpc("record_store_sale", { p_sale_id: sale, p_product_id: EBOOK, p_email: "" })).data).toBe("deja_active");
    const { data: purchase } = await db.from("store_purchases").select("user_id").eq("sale_id", sale).single();
    expect(purchase?.user_id).toBe(u.id);
    expect(await activeSubs(u.id)).toHaveLength(1);
    const intrus = await newUser("apres-admin");
    expect((await db.rpc("claim_store_sale", { p_user_id: intrus.id, p_sale_id: sale, p_product_id: EBOOK, p_email: "" })).error?.code).toBe("23505");
  });

  it("échéances : rappels à 30, 7 et 1 jour, une seule fois chacun, puis expiration", async () => {
    const u = await newUser("echeance");
    const { data: plan } = await db.from("subscription_plans").select("id").eq("code", "premium").single();
    const { data: sub } = await db
      .from("subscriptions")
      .insert({ user_id: u.id, plan_id: plan!.id, status: "active", starts_at: new Date(Date.now() - 300 * 864e5).toISOString(), ends_at: new Date(Date.now() + 20 * 864e5).toISOString(), source: "validation_admin" })
      .select("id")
      .single();
    const mine = async () => ((await db.rpc("subscription_reminders")).data ?? []).filter((r) => r.user_id === u.id).map((r) => r.stage);
    expect(await mine()).toEqual([30]);
    expect(await mine()).toEqual([]);
    await db.from("subscriptions").update({ ends_at: new Date(Date.now() + 5 * 864e5).toISOString() }).eq("id", sub!.id);
    expect(await mine()).toEqual([7]);
    await db.from("subscriptions").update({ ends_at: new Date(Date.now() + 3600e3).toISOString() }).eq("id", sub!.id);
    expect(await mine()).toEqual([1]);
    expect(await mine()).toEqual([]);

    await db.from("subscriptions").update({ ends_at: new Date(Date.now() - 1000).toISOString() }).eq("id", sub!.id);
    const { data: expired } = await db.rpc("expire_subscriptions");
    expect(expired?.filter((e) => e.user_id === u.id)).toHaveLength(1);
    expect(await activeSubs(u.id)).toHaveLength(0);
    const { data: notifs } = await db.from("notifications").select("title").eq("user_id", u.id).order("created_at");
    expect(notifs?.map((x) => x.title)).toEqual([
      "Votre accès Premium + e-book se termine dans 30 jours",
      "Votre accès Premium + e-book se termine dans 7 jours",
      "Votre accès Premium + e-book se termine demain",
      "Votre accès Premium + e-book est arrivé à échéance",
    ]);
  });
});
