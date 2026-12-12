/**
 * Citations signées par le fondateur et notification du matin, contre la base
 * Supabase LOCALE. Les notifications créées ici sont supprimées à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FOUNDER } from "@/lib/content/founder";
import { todayISO } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";
import { sendDailyQuote } from "@/server/jobs/notifications";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

describe.skipIf(!isLocal || !secretKey)("Citations du fondateur (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const today = todayISO();
  let memberId = "";
  let hiddenId = "";

  beforeAll(async () => {
    // Aucune notification « citation du jour » préexistante pour aujourd'hui (test idempotent)
    await db.from("notifications").delete().eq("kind", "citation_du_jour").gte("created_at", `${today}T00:00:00Z`);
    const { data } = await db.auth.admin.createUser({ email: `citation-${Date.now()}@exemple.test`, password: `Citation-${Date.now()}-Test`, email_confirm: true, user_metadata: { full_name: "Test Citation" } });
    memberId = data.user!.id;
  });

  afterAll(async () => {
    await db.from("notifications").delete().eq("kind", "citation_du_jour").gte("created_at", `${today}T00:00:00Z`);
    if (hiddenId) await db.from("quotes").delete().eq("id", hiddenId);
    if (memberId) await db.auth.admin.deleteUser(memberId);
  });

  it("les citations originales sont signées Roméo Pacôme Tsanang, avec une source", async () => {
    const { count: team } = await db.from("quotes").select("id", { count: "exact", head: true }).eq("author_name", "Équipe BRVM PILOT");
    expect(team).toBe(0);
    const { data: own } = await db.from("quotes").select("author_verified, source_label").eq("author_name", FOUNDER.name);
    expect(own!.length).toBeGreaterThan(0);
    for (const q of own!) expect(q).toMatchObject({ author_verified: true, source_label: FOUNDER.sourceLabel });
  });

  it("la date de modification change quand la citation est modifiée (image régénérée)", async () => {
    const { data: q } = await db.from("quotes").insert({ text: "Citation de test, masquée.", is_published: false }).select("id, updated_at").single();
    hiddenId = q!.id;
    await new Promise((r) => setTimeout(r, 20));
    const { data: after } = await db.from("quotes").update({ text: "Citation de test, modifiée." }).eq("id", hiddenId).select("updated_at").single();
    expect(Date.parse(after!.updated_at)).toBeGreaterThan(Date.parse(q!.updated_at));
    // Une citation masquée reste invisible sans compte administrateur
    const anon = createClient<Database>(url, publishableKey, { auth: { persistSession: false } });
    const { data: visible } = await anon.from("quotes").select("id").eq("id", hiddenId);
    expect(visible).toEqual([]);
  });

  it("la notification du matin ouvre la page de la citation, une seule fois par jour", async () => {
    const first = await sendDailyQuote(db, today);
    expect(first.sent).toBeGreaterThan(0);
    const { data: mine } = await db.from("notifications").select("title, body, link").eq("user_id", memberId).eq("kind", "citation_du_jour");
    expect(mine).toHaveLength(1);
    expect(mine![0].title).toBe("Votre citation du jour");
    expect(mine![0].link).toMatch(/^\/inspiration\/citations\/[0-9a-f-]{36}$/);
    expect(mine![0].body).toMatch(/^« .+ »/);
    const second = await sendDailyQuote(db, today);
    expect(second).toMatchObject({ skipped: "déjà envoyée aujourd'hui", sent: 0 });
  });
});
