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

  it("journal des sauvegardes : ni un membre ni un visiteur ne le lisent ou ne l'écrivent", async () => {
    const [a] = users;
    await service.from("backup_runs").insert({ archive: `test-${suffix}`, size_bytes: 1 });
    expect((await a.client.from("backup_runs").select("id")).data).toEqual([]);
    expect((await anon.from("backup_runs").select("id")).data ?? []).toEqual([]);
    expect((await a.client.from("backup_runs").insert({ archive: "faux", size_bytes: 1 })).error).not.toBeNull();
    expect((await service.from("backup_runs").select("id").eq("archive", `test-${suffix}`)).data).toHaveLength(1);
    await service.from("backup_runs").delete().eq("archive", `test-${suffix}`);
  });

  it("bilans du marché : lecture des seuls bilans publiés, aucune écriture par un membre ou un visiteur", async () => {
    const [a] = users;
    const day = `2001-01-${String(10 + Math.floor(Math.random() * 18)).padStart(2, "0")}`;
    const base = { kind: "seance", period_start: day, period_end: day, title: "Bilan de test", summary: "Résumé de test suffisamment long.", data: { v: 1 } };
    const { error } = await service.from("market_reports").insert([
      { ...base, slug: `seance-${day}`, status: "publie" },
      { ...base, slug: `seance-${day.replace("2001", "2002")}`, period_start: day.replace("2001", "2002"), period_end: day.replace("2001", "2002"), status: "masque" },
    ]);
    expect(error).toBeNull();
    try {
      const slugs = [`seance-${day}`, `seance-${day.replace("2001", "2002")}`];
      for (const client of [anon, a.client]) {
        const { data } = await client.from("market_reports").select("slug").in("slug", slugs);
        expect(data).toEqual([{ slug: `seance-${day}` }]);
      }
      expect((await a.client.from("market_reports").insert({ ...base, slug: "seance-2003-01-01", period_start: "2003-01-01", period_end: "2003-01-01" })).error).not.toBeNull();
      expect((await anon.from("market_reports").insert({ ...base, slug: "seance-2003-01-02", period_start: "2003-01-02", period_end: "2003-01-02" })).error).not.toBeNull();
      await a.client.from("market_reports").update({ title: "Piraté" }).eq("slug", `seance-${day}`);
      await a.client.from("market_reports").delete().eq("slug", `seance-${day}`);
      expect((await service.from("market_reports").select("title").eq("slug", `seance-${day}`).single()).data).toEqual({ title: "Bilan de test" });
    } finally {
      await service.from("market_reports").delete().like("slug", "seance-200%");
    }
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

  it("avis sur les acteurs agréés : chacun gère son avis, les commentaires restent anonymes et relus", async () => {
    const [a, b] = users;
    const amfId = 900_000 + Math.floor(Math.random() * 90_000);
    const { data: actor, error: actorError } = await service
      .from("market_actors")
      .insert({ amf_id: amfId, name: `SGI RLS ${suffix}`, type_label: "Sociétés de Gestion et d'Intermédiation (SGI)" })
      .select("id")
      .single();
    if (actorError) throw actorError;
    const actorId = actor.id;
    try {
      // Le membre ne peut pas se publier lui-même ni écrire au nom d'un autre
      expect((await a.client.from("actor_reviews").insert({ actor_id: actorId, rating: 4, comment: "Accueil rapide.", status: "publie" })).error).toBeNull();
      expect((await b.client.from("actor_reviews").insert({ actor_id: actorId, user_id: a.id, rating: 1 })).error).not.toBeNull();
      const mine = await a.client.from("actor_reviews").select("rating, comment, status").eq("actor_id", actorId).single();
      expect(mine.data).toEqual({ rating: 4, comment: "Accueil rapide.", status: "en_attente" });
      await a.client.from("actor_reviews").update({ status: "publie" }).eq("actor_id", actorId);
      expect((await service.from("actor_reviews").select("status").eq("actor_id", actorId).single()).data?.status).toBe("en_attente");

      // Un autre membre ne voit pas l'avis brut, ne peut ni le modifier ni le supprimer
      expect((await b.client.from("actor_reviews").select("*").eq("actor_id", actorId)).data).toEqual([]);
      await b.client.from("actor_reviews").update({ rating: 1 }).eq("actor_id", actorId).eq("user_id", a.id);
      await b.client.from("actor_reviews").delete().eq("actor_id", actorId).eq("user_id", a.id);
      expect((await service.from("actor_reviews").select("rating").eq("actor_id", actorId).single()).data?.rating).toBe(4);

      // La note compte tout de suite ; le commentaire attend la relecture
      const summary = (await b.client.rpc("actor_rating_summary")).data?.find((r) => r.actor_id === actorId);
      expect(summary).toMatchObject({ reviews: 1, stars: [0, 0, 0, 1, 0] });
      expect(Number(summary?.average)).toBe(4);
      expect((await b.client.rpc("actor_public_reviews", { p_actor: actorId })).data).toEqual([]);

      // Modération : un administrateur publie, sans pouvoir changer la note du membre
      await service.from("profiles").update({ role: "administrateur" }).eq("id", b.id);
      const moderated = await b.client.from("actor_reviews").update({ status: "publie", rating: 1 }).eq("actor_id", actorId).eq("user_id", a.id).select("status, rating, moderated_by").single();
      expect(moderated.data).toEqual({ status: "publie", rating: 4, moderated_by: b.id });
      await service.from("profiles").update({ role: "gratuit" }).eq("id", b.id);
      const published = (await b.client.rpc("actor_public_reviews", { p_actor: actorId })).data ?? [];
      expect(published).toHaveLength(1);
      expect(published[0]).toMatchObject({ rating: 4, comment: "Accueil rapide." });
      expect(Object.keys(published[0]).sort()).toEqual(["comment", "rating", "updated_at"]);

      // Un commentaire modifié repasse en relecture ; un visiteur anonyme ne lit rien
      await a.client.from("actor_reviews").update({ comment: "Accueil rapide, frais clairs." }).eq("actor_id", actorId);
      expect((await service.from("actor_reviews").select("status").eq("actor_id", actorId).single()).data?.status).toBe("en_attente");
      expect((await anon.rpc("actor_rating_summary")).error).not.toBeNull();
      expect((await anon.from("actor_reviews").select("*")).data ?? []).toEqual([]);

      // Un avis rejeté ne compte plus ; le membre peut retirer son avis
      await service.from("actor_reviews").update({ status: "rejete" }).eq("actor_id", actorId);
      expect((await b.client.rpc("actor_rating_summary")).data?.find((r) => r.actor_id === actorId)).toBeUndefined();
      expect((await a.client.from("actor_reviews").delete().eq("actor_id", actorId)).error).toBeNull();
      expect((await service.from("actor_reviews").select("rating").eq("actor_id", actorId)).data).toEqual([]);
    } finally {
      await service.from("market_actors").delete().eq("id", actorId);
    }
  });

  it("acteurs agréés : le site vérifié est public, daté, en https et ni un membre ni la lecture quotidienne ne le modifient", async () => {
    const [a] = users;
    const amfId = 900_000 + Math.floor(Math.random() * 90_000);
    const base = { amf_id: amfId, name: `SGO RLS ${suffix}`, type_label: "Sociétés de Gestion d'OPCVM" };
    const site = "https://www.sgo-exemple.ci";
    const { data: actor, error } = await service
      .from("market_actors")
      .insert({ ...base, website_verified: site, website_verified_on: "2026-12-15" })
      .select("id")
      .single();
    if (error) throw error;
    const read = async () =>
      (await service.from("market_actors").select("website, website_verified, website_verified_on").eq("id", actor.id).single()).data;
    try {
      expect((await anon.from("market_actors").select("website_verified, website_verified_on").eq("id", actor.id).single()).data).toEqual({
        website_verified: site,
        website_verified_on: "2026-12-15",
      });
      // Un membre ne peut pas changer l'adresse
      await a.client.from("market_actors").update({ website_verified: "https://autre-site.example.com" }).eq("id", actor.id);
      expect((await read())?.website_verified).toBe(site);
      // Adresse non sécurisée, ou sans date de vérification : refusée
      expect((await service.from("market_actors").update({ website_verified: "http://www.sgo-exemple.ci" }).eq("id", actor.id)).error).not.toBeNull();
      expect((await service.from("market_actors").update({ website_verified_on: null }).eq("id", actor.id)).error).not.toBeNull();
      // La lecture quotidienne de l'AMF-UMOA (mêmes colonnes que la tâche planifiée) ne l'efface pas
      const sync = await service
        .from("market_actors")
        .upsert({ ...base, website: null, is_active: true, synced_at: new Date().toISOString() }, { onConflict: "amf_id" });
      expect(sync.error).toBeNull();
      expect(await read()).toEqual({ website: null, website_verified: site, website_verified_on: "2026-12-15" });
    } finally {
      await service.from("market_actors").delete().eq("id", actor.id);
    }
  });

  it("acteurs agréés : seul un administrateur corrige les coordonnées, jamais le nom ni l'agrément", async () => {
    const [a, b] = users;
    const amfId = 900_000 + Math.floor(Math.random() * 90_000);
    const base = { amf_id: amfId, name: `SGI Corr ${suffix}`, type_label: "Sociétés de Gestion et d'Intermédiation (SGI)" };
    const { data: actor, error } = await service
      .from("market_actors")
      .insert({ ...base, website: "https://www.ancien-site.ci", email: "info@ancien-site.ci", approval_ref: "SGI/2000-01" })
      .select("id")
      .single();
    if (error) throw error;
    const cols = "name, approval_ref, website, website_verified, website_verified_on, email_override, corrected_at, corrected_by, website_check_status, website_failing_since";
    const read = async () => (await service.from("market_actors").select(cols).eq("id", actor.id).single()).data;
    try {
      // Un membre ne peut rien corriger
      await a.client.from("market_actors").update({ email_override: "contact@autre.ci" }).eq("id", actor.id);
      expect((await read())?.email_override).toBeNull();

      await service.from("profiles").update({ role: "administrateur" }).eq("id", b.id);
      // L'administrateur ne touche ni au nom ni à l'agrément, ni à l'état du contrôle des liens
      expect((await b.client.from("market_actors").update({ name: "Autre nom" }).eq("id", actor.id)).error).not.toBeNull();
      expect((await b.client.from("market_actors").update({ approval_ref: "X" }).eq("id", actor.id)).error).not.toBeNull();
      expect((await b.client.from("market_actors").update({ website_check_status: "ok" }).eq("id", actor.id)).error).not.toBeNull();

      // Un lien en panne, puis la correction de l'administrateur : date, auteur, contrôle remis à zéro
      await service.from("market_actors").update({ website_check_status: "erreur", website_failing_since: "2026-12-01T00:00:00Z" }).eq("id", actor.id);
      const fix = await b.client
        .from("market_actors")
        .update({ website_verified: "https://nouveau-site.ci", email_override: "contact@nouveau-site.ci" })
        .eq("id", actor.id)
        .select("id");
      expect(fix.error).toBeNull();
      expect(fix.data).toHaveLength(1);
      const after = await read();
      expect(after).toMatchObject({
        name: base.name,
        approval_ref: "SGI/2000-01",
        website: "https://www.ancien-site.ci",
        website_verified: "https://nouveau-site.ci",
        email_override: "contact@nouveau-site.ci",
        corrected_by: b.id,
        website_check_status: null,
        website_failing_since: null,
      });
      expect(after?.website_verified_on).toBe(new Date().toISOString().slice(0, 10));
      expect(after?.corrected_at).not.toBeNull();
      // Valeurs invalides refusées en base
      expect((await b.client.from("market_actors").update({ email_override: "pas-un-email" }).eq("id", actor.id)).error).not.toBeNull();
      expect((await b.client.from("market_actors").update({ phone_override: "abc" }).eq("id", actor.id)).error).not.toBeNull();

      // La lecture quotidienne de l'AMF-UMOA ne remplace pas les corrections
      await service.from("market_actors").upsert({ ...base, website: "https://www.ancien-site.ci", email: "info@ancien-site.ci", synced_at: new Date().toISOString() }, { onConflict: "amf_id" });
      expect(await read()).toMatchObject({ website_verified: "https://nouveau-site.ci", email_override: "contact@nouveau-site.ci" });

      // Vider la correction rend la valeur officielle
      await b.client.from("market_actors").update({ website_verified: null, email_override: null }).eq("id", actor.id);
      expect(await read()).toMatchObject({ website_verified: null, website_verified_on: null, email_override: null });
    } finally {
      await service.from("profiles").update({ role: "gratuit" }).eq("id", b.id);
      await service.from("market_actors").delete().eq("id", actor.id);
    }
  });

  it("vidéothèque : un membre ne lit que les vidéos visibles et ne peut rien modifier", async () => {
    const [a] = users;
    const ids = [`Rls${suffix}`.slice(0, 11).padEnd(11, "x"), `Msk${suffix}`.slice(0, 11).padEnd(11, "y")];
    const base = { channel_title: "Chaîne test", published_at: "2026-12-01T10:00:00Z", source: "manuel" as const };
    const { error } = await service.from("brvm_videos").insert([
      { ...base, youtube_id: ids[0], title: "BRVM : vidéo visible", status: "visible" },
      { ...base, youtube_id: ids[1], title: "BRVM : vidéo masquée", status: "masquee" },
    ]);
    if (error) throw error;
    try {
      const seen = (await a.client.from("brvm_videos").select("youtube_id").in("youtube_id", ids)).data ?? [];
      expect(seen.map((v) => v.youtube_id)).toEqual([ids[0]]);
      expect((await anon.from("brvm_videos").select("youtube_id").in("youtube_id", ids)).data ?? []).toEqual([]);
      // Ni ajout, ni modification, ni suppression par un membre
      expect((await a.client.from("brvm_videos").insert({ ...base, youtube_id: "zzzzzzzzzzz", title: "BRVM : ajout" })).error).not.toBeNull();
      await a.client.from("brvm_videos").update({ status: "visible" }).eq("youtube_id", ids[1]);
      await a.client.from("brvm_videos").delete().eq("youtube_id", ids[0]);
      const after = (await service.from("brvm_videos").select("youtube_id, status").in("youtube_id", ids).order("youtube_id")).data ?? [];
      expect(after).toHaveLength(2);
      expect(after.find((v) => v.youtube_id === ids[1])?.status).toBe("masquee");
      // Les chaînes suivies (et leurs erreurs de lecture) restent réservées à l'administration
      expect((await a.client.from("video_channels").select("*")).data ?? []).toEqual([]);
      expect((await a.client.from("video_channels").insert({ channel_id: "UC0000000000000000000009" })).error).not.toBeNull();
    } finally {
      await service.from("brvm_videos").delete().in("youtube_id", ids);
    }
  });

  it("parcours vidéo : un membre lit les parcours actifs, sans les vidéos masquées, et ne peut rien modifier", async () => {
    const [a] = users;
    const ids = [`Pa1${suffix}`.slice(0, 11).padEnd(11, "p"), `Pa2${suffix}`.slice(0, 11).padEnd(11, "q")];
    const plIds = [`PLrlsactif${suffix}`.padEnd(20, "a").slice(0, 30), `PLrlsinactif${suffix}`.padEnd(20, "b").slice(0, 30)];
    const base = { channel_title: "Chaîne test", published_at: "2026-12-01T10:00:00Z", source: "parcours" as const };
    try {
      const { data: vids, error } = await service
        .from("brvm_videos")
        .insert([
          { ...base, youtube_id: ids[0], title: "Leçon 1 : la bourse", status: "visible" },
          { ...base, youtube_id: ids[1], title: "Leçon 2 : masquée", status: "masquee" },
        ])
        .select("id, youtube_id");
      if (error) throw error;
      const { data: pls, error: e2 } = await service
        .from("video_playlists")
        .insert([
          { playlist_id: plIds[0], title: "Parcours actif", is_enabled: true },
          { playlist_id: plIds[1], title: "Parcours suspendu", is_enabled: false },
        ])
        .select("id, playlist_id");
      if (e2) throw e2;
      const active = pls!.find((p) => p.playlist_id === plIds[0])!.id;
      const off = pls!.find((p) => p.playlist_id === plIds[1])!.id;
      const items = vids!.map((v, position) => ({ playlist_id: active, video_id: v.id, position }));
      await service.from("video_playlist_items").insert([...items, { playlist_id: off, video_id: vids![0].id, position: 0 }]);

      const { data: seen } = await a.client
        .from("video_playlists")
        .select("id, video_playlist_items(position, brvm_videos(youtube_id))")
        .in("playlist_id", plIds);
      expect(seen?.map((p) => p.id)).toEqual([active]);
      // L'élément masqué est renvoyé sans vidéo : seule la vidéo visible est lisible
      expect(seen?.[0].video_playlist_items.flatMap((i) => (i.brvm_videos ? [i.brvm_videos.youtube_id] : []))).toEqual([ids[0]]);
      expect((await a.client.from("video_playlist_items").select("playlist_id").eq("playlist_id", off)).data ?? []).toEqual([]);
      expect((await anon.from("video_playlists").select("id").in("playlist_id", plIds)).data ?? []).toEqual([]);

      // Ni ajout, ni modification, ni suppression par un membre
      expect((await a.client.from("video_playlists").insert({ playlist_id: "PLmembrepirate000000000", title: "Pirate" })).error).not.toBeNull();
      await a.client.from("video_playlists").update({ is_enabled: true }).eq("id", off);
      await a.client.from("video_playlist_items").delete().eq("playlist_id", active);
      expect((await service.from("video_playlists").select("is_enabled").eq("id", off).single()).data?.is_enabled).toBe(false);
      expect((await service.from("video_playlist_items").select("video_id").eq("playlist_id", active)).data).toHaveLength(2);
    } finally {
      await service.from("video_playlists").delete().in("playlist_id", plIds);
      await service.from("brvm_videos").delete().in("youtube_id", ids);
    }
  });

  it("Académie : Débutant gratuit, Intermédiaire et Expert réservés au Premium (règle fixée en base)", async () => {
    const [a] = users;
    const { data: course, error } = await service
      .from("courses")
      .insert({ category: "comprendre_brvm", title: "Parcours de test", slug: `niveaux-${suffix}`, level: "expert", is_premium: false, is_published: true, position: 999 })
      .select("id, is_premium")
      .single();
    if (error) throw error;
    try {
      // Le niveau décide : un parcours Expert est Premium, même si l'on demande le contraire
      expect(course.is_premium).toBe(true);
      const { data: lesson, error: lessonError } = await service
        .from("lessons")
        .insert({ course_id: course.id, title: "Leçon de test", slug: "lecon-test", content: "Contenu réservé.", is_published: true, position: 1 })
        .select("id")
        .single();
      if (lessonError) throw lessonError;

      // Un membre sans Premium ne lit pas la leçon ; le plan du cours la montre verrouillée
      expect((await a.client.from("lessons").select("id").eq("id", lesson.id)).data).toEqual([]);
      const { data: outline } = await a.client.rpc("get_course_outline", { p_course_id: course.id });
      expect(outline?.map((l) => l.locked)).toEqual([true]);

      // Intermédiaire : Premium aussi
      const { data: mid } = await service.from("courses").update({ level: "intermediaire" }).eq("id", course.id).select("is_premium").single();
      expect(mid?.is_premium).toBe(true);
      expect((await a.client.from("lessons").select("id").eq("id", lesson.id)).data).toEqual([]);

      // Débutant : gratuit, et impossible de le réserver au Premium à part
      const { data: free } = await service.from("courses").update({ level: "debutant" }).eq("id", course.id).select("is_premium").single();
      expect(free?.is_premium).toBe(false);
      expect((await a.client.from("lessons").select("id").eq("id", lesson.id)).data).toHaveLength(1);
      const { data: forced } = await service.from("courses").update({ is_premium: true }).eq("id", course.id).select("is_premium").single();
      expect(forced?.is_premium).toBe(false);

      // Tous les parcours suivent la règle
      const { data: all } = await service.from("courses").select("level, is_premium");
      expect(all?.length).toBeGreaterThan(0);
      expect(all?.every((c) => c.is_premium === (c.level !== "debutant"))).toBe(true);
    } finally {
      await service.from("courses").delete().eq("id", course.id);
    }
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
