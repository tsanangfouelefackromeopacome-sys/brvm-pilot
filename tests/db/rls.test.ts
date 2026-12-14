/**
 * Vérifie, contre une base Supabase locale réelle, que :
 * - un membre ne peut ni lire ni modifier les données privées d'un autre membre ;
 * - un visiteur anonyme n'accède à aucune donnée personnelle ;
 * - les fonctions d'administration refusent les non-administrateurs ;
 * - les colonnes sensibles (rôle, suspension, bonnes réponses des quiz, erreurs des sources) restent protégées.
 *
 * Deux comptes jetables sont créés puis supprimés (suppression en cascade).
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

type Db = SupabaseClient<Database>;
const options = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!isLocal || !publishableKey || !secretKey)("RLS et droits (base locale)", () => {
  const service: Db = createClient<Database>(url, secretKey, options);
  const anon: Db = createClient<Database>(url, publishableKey, options);
  const suffix = Math.random().toString(36).slice(2, 10);
  const password = `Rls-${suffix}-Test2026`;
  const users: { id: string; email: string; client: Db }[] = [];
  let portfolioA = "";
  let transactionA = "";
  let securityId = "";

  async function createMember(label: string) {
    const email = `rls-${label}-${suffix}@exemple.test`;
    const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } });
    if (error || !data.user) throw error ?? new Error("Création du compte de test impossible");
    const client = createClient<Database>(url, publishableKey, options);
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    users.push({ id: data.user.id, email, client });
    return users.at(-1)!;
  }

  beforeAll(async () => {
    const a = await createMember("a");
    await createMember("b");
    const { data: security } = await anon.from("securities").select("id").limit(1).single();
    securityId = security!.id;
    const { data: portfolio, error } = await a.client.from("portfolios").insert({ name: "Portefeuille RLS" }).select("id").single();
    if (error) throw error;
    portfolioA = portfolio.id;
    const { data: tx, error: txError } = await a.client
      .from("transactions")
      .insert({ portfolio_id: portfolioA, security_id: securityId, side: "achat", trade_date: "2026-01-15", quantity: 10, unit_price: 1000 })
      .select("id")
      .single();
    if (txError) throw txError;
    transactionA = tx.id;
  });

  afterAll(async () => {
    for (const u of users) await service.auth.admin.deleteUser(u.id);
  });

  it("le propriétaire voit son portefeuille et sa transaction", async () => {
    const [a] = users;
    const { data } = await a.client.from("transactions").select("id").eq("id", transactionA);
    expect(data).toHaveLength(1);
  });

  it("un autre membre ne voit ni le portefeuille ni les transactions", async () => {
    const b = users[1];
    expect((await b.client.from("portfolios").select("id").eq("id", portfolioA)).data).toEqual([]);
    expect((await b.client.from("transactions").select("id").eq("portfolio_id", portfolioA)).data).toEqual([]);
    expect((await b.client.from("profiles").select("id").eq("id", users[0].id)).data).toEqual([]);
  });

  it("un autre membre ne peut ni modifier, ni supprimer, ni écrire dans le portefeuille d'autrui", async () => {
    const b = users[1];
    const upd = await b.client.from("transactions").update({ quantity: 999 }).eq("id", transactionA).select("id");
    expect(upd.data ?? []).toEqual([]);
    const del = await b.client.from("transactions").delete().eq("id", transactionA).select("id");
    expect(del.data ?? []).toEqual([]);
    const ins = await b.client
      .from("transactions")
      .insert({ portfolio_id: portfolioA, security_id: securityId, side: "achat", trade_date: "2026-01-16", quantity: 1, unit_price: 1000 });
    expect(ins.error?.code).toBe("42501");
    const forged = await b.client
      .from("transactions")
      .insert({ user_id: users[0].id, portfolio_id: portfolioA, security_id: securityId, side: "achat", trade_date: "2026-01-16", quantity: 1, unit_price: 1000 });
    expect(forged.error?.code).toBe("42501");
    const { data: still } = await service.from("transactions").select("quantity").eq("id", transactionA).single();
    expect(still?.quantity).toBe(10);
  });

  it("un membre ne peut pas s'attribuer un rôle ni lever une suspension", async () => {
    const [a] = users;
    expect((await a.client.from("profiles").update({ role: "admin" } as never).eq("id", a.id)).error?.code).toBe("42501");
    expect((await a.client.from("profiles").update({ suspended: false } as never).eq("id", a.id)).error?.code).toBe("42501");
    expect((await a.client.from("profiles").update({ full_name: "Nom modifié" }).eq("id", a.id)).error).toBeNull();
  });

  it("les fonctions d'administration refusent un membre", async () => {
    const [a, b] = users;
    expect((await a.client.rpc("admin_stats")).error?.code).toBe("42501");
    expect((await a.client.rpc("admin_list_users", {})).error?.code).toBe("42501");
    expect((await a.client.rpc("admin_set_user_role", { target_user: b.id, new_role: "admin" })).error?.code).toBe("42501");
    expect((await a.client.rpc("admin_set_user_suspended", { target_user: b.id, is_suspended: true })).error?.code).toBe("42501");
  });

  it("un membre ne peut pas écrire de notification, d'événement ou de journal au nom d'un autre", async () => {
    const [a, b] = users;
    expect((await a.client.from("notifications").insert({ user_id: b.id, kind: "info", title: "Usurpation" } as never)).error).not.toBeNull();
    expect((await a.client.from("app_events").insert({ user_id: b.id, event_type: "partage" } as never)).error).not.toBeNull();
    expect((await a.client.from("admin_logs").insert({ admin_id: a.id, action: "x", entity_type: "y" } as never)).error).not.toBeNull();
    expect((await a.client.from("admin_logs").select("id").limit(1)).data).toEqual([]);
  });

  it("les bonnes réponses des quiz ne sont jamais lisibles par un membre", async () => {
    const [a] = users;
    expect((await a.client.from("quiz_questions").select("correct_index").limit(1)).data).toEqual([]);
  });

  it("un visiteur anonyme n'accède à aucune donnée personnelle", async () => {
    for (const table of ["profiles", "portfolios", "transactions", "notifications", "payments", "subscriptions", "ai_conversations", "ai_messages", "contact_messages", "admin_logs", "app_events", "favorites", "data_sources"] as const) {
      const { data } = await anon.from(table).select("*").limit(1);
      expect(data ?? [], table).toEqual([]);
    }
  });

  it("Ma sélection : chacun ne voit et ne modifie que ses propres secteurs suivis", async () => {
    const [a, b] = users;
    const { data: company } = await anon.from("companies").select("sector").limit(1).single();
    const sector = company!.sector;
    expect((await a.client.from("watched_sectors").insert({ sector })).error).toBeNull();
    expect((await a.client.from("watched_sectors").select("sector")).data).toEqual([{ sector }]);
    // Un autre membre ne voit rien, ne peut ni retirer ni écrire au nom d'autrui
    expect((await b.client.from("watched_sectors").select("*")).data).toEqual([]);
    await b.client.from("watched_sectors").delete().eq("user_id", a.id);
    expect((await service.from("watched_sectors").select("sector").eq("user_id", a.id)).data).toEqual([{ sector }]);
    expect((await b.client.from("watched_sectors").insert({ user_id: a.id, sector })).error).not.toBeNull();
    // Un secteur absent de la cote est refusé ; un visiteur anonyme ne lit rien
    expect((await a.client.from("watched_sectors").insert({ sector: "Secteur inventé" })).error).not.toBeNull();
    expect((await anon.from("watched_sectors").select("*")).data ?? []).toEqual([]);
    expect((await a.client.from("watched_sectors").delete().eq("sector", sector)).error).toBeNull();
    expect((await a.client.from("watched_sectors").select("sector")).data).toEqual([]);
  });

  it("l'état public de la source de marché n'expose ni erreur ni configuration", async () => {
    const { data, error } = await anon.rpc("market_source_status", { p_code: "demo_marche" });
    expect(error).toBeNull();
    expect(Object.keys(data?.[0] ?? {}).sort()).toEqual(["code", "is_demo", "last_sync_at", "name", "provider", "status"]);
  });

  it("un message de contact anonyme ne peut pas être pré-marqué comme traité", async () => {
    const forged = await anon
      .from("contact_messages")
      .insert({ name: "Test", email: "test@exemple.test", subject: "question", message: "Message de test suffisamment long.", status: "traite" });
    expect(forged.error).not.toBeNull();
  });

  it("les vidéos : un membre ne peut pas en ajouter, un visiteur ne voit pas les vidéos masquées", async () => {
    const [a] = users;
    const forged = await a.client.from("social_videos").insert({ platform: "tiktok", url: `https://www.tiktok.com/@rls/video/${suffix}`, title: "Vidéo pirate" });
    expect(forged.error?.code).toBe("42501");

    const { data: hidden, error } = await service
      .from("social_videos")
      .insert({ platform: "youtube", url: `https://www.youtube.com/watch?v=rls${suffix}`, title: "Vidéo masquée RLS", is_active: false })
      .select("id")
      .single();
    expect(error).toBeNull();
    try {
      expect((await anon.from("social_videos").select("id").eq("id", hidden!.id)).data).toEqual([]);
      expect((await a.client.from("social_videos").select("id").eq("id", hidden!.id)).data).toEqual([]);
      const tamper = await a.client.from("social_videos").update({ is_active: true }, { count: "exact" }).eq("id", hidden!.id);
      expect(tamper.count ?? 0).toBe(0);
      // Le lien doit pointer vers une plateforme acceptée (contrôle en base)
      const offsite = await service.from("social_videos").insert({ platform: "tiktok", url: "https://exemple.com/tiktok.com/video", title: "Lien externe" });
      expect(offsite.error?.code).toBe("23514");
    } finally {
      await service.from("social_videos").delete().eq("id", hidden!.id);
    }
  });

  it("les appareils de notification : chacun ne voit que les siens, ajout uniquement par la fonction dédiée", async () => {
    const [a, b] = users;
    const keys = { p_p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", p_auth: "tBHItJI5svbpez7KI4CCXg" };
    const endpoint = `https://fcm.googleapis.com/fcm/send/rls-${suffix}`;

    // Insertion directe refusée (même pour soi)
    const direct = await a.client.from("push_subscriptions").insert({ user_id: a.id, endpoint, p256dh: keys.p_p256dh, auth: keys.p_auth });
    expect(direct.error?.code).toBe("42501");
    // Le visiteur anonyme ne peut pas enregistrer d'appareil
    expect((await anon.rpc("register_push_subscription", { p_endpoint: endpoint, ...keys })).error).not.toBeNull();
    // Adresse hors des services de notification refusée en base
    expect((await a.client.rpc("register_push_subscription", { p_endpoint: "https://exemple.com/push", ...keys })).error?.code).toBe("23514");

    expect((await a.client.rpc("register_push_subscription", { p_endpoint: endpoint, ...keys })).error).toBeNull();
    expect((await a.client.from("push_subscriptions").select("endpoint")).data).toEqual([{ endpoint }]);
    // B ne voit ni ne supprime l'appareil de A
    expect((await b.client.from("push_subscriptions").select("id")).data).toEqual([]);
    const del = await b.client.from("push_subscriptions").delete({ count: "exact" }).eq("endpoint", endpoint);
    expect(del.count ?? 0).toBe(0);
    expect((await anon.from("push_subscriptions").select("id")).data).toEqual([]);

    // Navigateur partagé : B se connecte sur le même appareil et l'active, l'appareil passe à B
    expect((await b.client.rpc("register_push_subscription", { p_endpoint: endpoint, ...keys })).error).toBeNull();
    expect((await a.client.from("push_subscriptions").select("id")).data).toEqual([]);
    expect((await b.client.from("push_subscriptions").select("endpoint")).data).toEqual([{ endpoint }]);

    // Suppression de son propre appareil
    const own = await b.client.from("push_subscriptions").delete({ count: "exact" }).eq("endpoint", endpoint);
    expect(own.count).toBe(1);
  });
});
