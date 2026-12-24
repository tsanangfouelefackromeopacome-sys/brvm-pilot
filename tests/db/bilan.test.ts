/**
 * Notification du soir « Bilan de la séance », contre la base Supabase LOCALE :
 * rien pour les données de démonstration, une seule annonce par séance réelle,
 * avec le bilan en image de la séance (lien de la notification).
 * Les cotations « réelles » insérées ici sont des valeurs de test, supprimées à la fin.
 * Ne JAMAIS lancer ces tests contre une base de production.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatDateLong, todayISO } from "@/lib/format";
import type { Database } from "@/lib/supabase/database.types";
import { dailySlug, reportPath, type DailyReportData } from "@/lib/market/reports";
import { announceSessionRecap } from "@/server/jobs/session-recap";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const isLocal = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

describe.skipIf(!isLocal || !secretKey)("Bilan du soir (base locale)", () => {
  const db: SupabaseClient<Database> = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const today = todayISO();
  const title = `Bilan de la séance du ${formatDateLong(today)}`;
  const inserted: number[] = [];
  let memberId = "";

  beforeAll(async () => {
    const { data } = await db.auth.admin.createUser({ email: `bilan-${Date.now()}@exemple.test`, password: `Bilan-${Date.now()}-Test`, email_confirm: true, user_metadata: { full_name: "Test Bilan" } });
    memberId = data.user!.id;
  });

  afterAll(async () => {
    if (inserted.length) await db.from("market_prices").delete().in("id", inserted);
    await db.from("notifications").delete().eq("kind", "bilan_seance").eq("title", title);
    await db.from("market_reports").delete().eq("slug", dailySlug(today));
    if (memberId) await db.auth.admin.deleteUser(memberId);
  });

  it("n'annonce rien tant qu'il n'y a que des données de démonstration", async () => {
    const { count } = await db.from("market_prices").select("id", { count: "exact", head: true }).eq("is_demo", false);
    expect(count).toBe(0);
    const res = await announceSessionRecap(db, today);
    expect(res.sent).toBe(0);
    expect(res.skipped).toMatch(/démonstration/);
  });

  it("annonce une séance réelle une seule fois, avec le lien vers le bilan en image", async () => {
    const { data: securities } = await db.from("securities").select("id").limit(2);
    const rows = securities!.map((s, i) => ({ security_id: s.id, price_date: today, close: i === 0 ? 1100 : 900, volume: 10, traded_value: 1_000_000, is_demo: false }));
    const { data, error } = await db.from("market_prices").upsert(rows, { onConflict: "security_id,price_date" }).select("id");
    expect(error).toBeNull();
    inserted.push(...data!.map((r) => r.id));

    const first = await announceSessionRecap(db, today);
    expect(first.sent).toBeGreaterThan(0);
    const { data: mine } = await db.from("notifications").select("title, body, link").eq("user_id", memberId).eq("kind", "bilan_seance");
    expect(mine).toHaveLength(1);
    expect(mine![0]).toMatchObject({ title, link: reportPath(dailySlug(today)) });
    expect(mine![0].body).toMatch(/hausse|baisse/);
    expect(mine![0].body).toMatch(/bilan en image/);

    // Le bilan en image existe, publié, avec les chiffres de la séance
    const { data: report } = await db.from("market_reports").select("kind, status, provisional, notified_at, data").eq("slug", dailySlug(today)).single();
    expect(report).toMatchObject({ kind: "seance", status: "publie", provisional: true });
    expect(report!.notified_at).not.toBeNull();
    const figures = report!.data as unknown as DailyReportData;
    expect(figures.date).toBe(today);
    expect(figures.listed).toBe(2);

    const second = await announceSessionRecap(db, today);
    expect(second).toMatchObject({ skipped: "séance déjà annoncée", sent: 0 });
  });

  it("respecte la préférence « Bilan du soir » désactivée", async () => {
    await db.from("notifications").delete().eq("kind", "bilan_seance").eq("title", title);
    const { data: p } = await db.from("profiles").select("notification_preferences").eq("id", memberId).single();
    await db.from("profiles").update({ notification_preferences: { ...(p!.notification_preferences as object), bilan_du_soir: false } }).eq("id", memberId);
    await announceSessionRecap(db, today);
    const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", memberId).eq("kind", "bilan_seance");
    expect(count).toBe(0);
  });
});
