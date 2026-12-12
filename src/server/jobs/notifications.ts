import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { parseNotificationPreferences, type NotificationPreferences } from "@/lib/validation/profile";
import { displayAuthor } from "@/lib/content/constants";
import { FOUNDER, isFounderQuote, quoteCardPath, quotePagePath } from "@/lib/content/founder";
import { videoPlatformLabel } from "@/lib/content/videos";
import { dayNumber } from "@/server/queries/content";
import { deliverPush, type PushTarget } from "@/server/push";

type Service = SupabaseClient<Database>;

/** Destinataires actifs ayant activé une préférence (activée par défaut si absente). */
export async function recipients(db: Service, pref: keyof NotificationPreferences) {
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("profiles").select("id, notification_preferences").eq("suspended", false).range(from, from + 999);
    if (error) throw new Error(`profils : ${error.message}`);
    for (const p of data ?? []) if (parseNotificationPreferences(p.notification_preferences)[pref]) ids.push(p.id);
    if (!data || data.length < 1000) break;
  }
  return ids;
}

export async function insertInChunks(db: Service, rows: Database["public"]["Tables"]["notifications"]["Insert"][]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("notifications").insert(rows.slice(i, i + 500));
    if (error) throw new Error(`notifications : ${error.message}`);
  }
}

/** Appareils (Web Push) des membres indiqués */
export async function subscriptionsOf(db: Service, userIds: string[]) {
  const out: PushTarget[] = [];
  for (let i = 0; i < userIds.length; i += 200) {
    const { data, error } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").in("user_id", userIds.slice(i, i + 200));
    if (error) throw new Error(`appareils : ${error.message}`);
    out.push(...(data ?? []));
  }
  return out;
}

/** Vidéo active associée, sinon la vidéo active la plus récente (ou null). */
async function pickVideo(db: Service, videoId: string | null) {
  if (videoId) {
    const { data } = await db.from("social_videos").select("id, platform, title").eq("id", videoId).eq("is_active", true).maybeSingle();
    if (data) return data;
  }
  const { data } = await db
    .from("social_videos")
    .select("id, platform, title")
    .eq("is_active", true)
    .order("published_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

/** Citation du jour : une seule diffusion par jour (idempotent). */
export async function sendDailyQuote(db: Service, today: string) {
  const { count } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("kind", "citation_du_jour")
    .gte("created_at", `${today}T00:00:00Z`);
  if (count) return { skipped: "déjà envoyée aujourd'hui", sent: 0 };

  const { data: scheduled } = await db.from("quotes").select("*").eq("scheduled_for", today).eq("is_published", true).maybeSingle();
  let quote = scheduled;
  if (!quote) {
    const { data: all } = await db.from("quotes").select("*").eq("is_published", true).order("created_at").order("id");
    quote = all?.length ? all[dayNumber(today) % all.length] : null;
  }
  if (!quote) return { skipped: "aucune citation publiée", sent: 0 };

  const author = displayAuthor(quote);
  // Vidéo à regarder : celle associée à la citation, sinon la plus récente
  const video = await pickVideo(db, quote.video_id);
  const videoLine = video ? ` · À regarder : « ${video.title} » sur ${videoPlatformLabel(video.platform)}.` : "";
  const body = `« ${quote.text} »${author ? ` — ${author}` : ""}`.slice(0, 1000 - videoLine.length) + videoLine;
  // La page de la citation réunit le texte, l'image à partager et la vidéo
  const link = quotePagePath(quote.id);
  const ids = await recipients(db, "citation_du_jour");
  await insertInChunks(db, ids.map((user_id) => ({ user_id, kind: "citation_du_jour", title: "Votre citation du jour", body, link })));

  // Sur les appareils autorisés : photo du fondateur dans le coin, image de la citation (Android)
  const push = await deliverPush(await subscriptionsOf(db, ids), {
    title: isFounderQuote(quote) ? `Citation du jour · ${FOUNDER.name}` : "Votre citation du jour",
    body: `« ${quote.text} »${author && !isFounderQuote(quote) ? ` — ${author}` : ""}`.slice(0, 280),
    url: link,
    tag: "citation-du-jour",
    icon: isFounderQuote(quote) ? FOUNDER.icon : undefined,
    image: quoteCardPath(quote),
  });
  if (push.gone.length) await db.from("push_subscriptions").delete().in("id", push.gone);
  return { sent: ids.length, push: { sent: push.sent, failed: push.failed, configured: push.configured } };
}

/**
 * Alertes dividendes : détachement dans les 7 prochains jours pour les titres
 * réellement détenus. Le titre de la notification sert de clé de dédoublonnage.
 */
export async function sendDividendAlerts(db: Service, today: string) {
  const horizon = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const { data: dividends, error } = await db
    .from("dividends")
    .select("id, security_id, amount_per_share, ex_date, payment_date, source_type, securities(symbol)")
    .gte("ex_date", today)
    .lte("ex_date", horizon);
  if (error) throw new Error(`dividendes : ${error.message}`);
  if (!dividends?.length) return { sent: 0 };

  const allowed = new Set(await recipients(db, "alertes_dividendes"));
  let sent = 0;
  for (const d of dividends) {
    const symbol = d.securities?.symbol ?? "?";
    const { data: tx } = await db.from("transactions").select("user_id, side, quantity").eq("security_id", d.security_id);
    const held = new Map<string, number>();
    for (const t of tx ?? []) held.set(t.user_id, (held.get(t.user_id) ?? 0) + (t.side === "achat" ? t.quantity : -t.quantity));
    const holders = [...held].filter(([uid, q]) => q > 0 && allowed.has(uid)).map(([uid]) => uid);
    if (!holders.length) continue;

    const title = `Détachement du dividende ${symbol} le ${d.ex_date!.split("-").reverse().join("/")}`;
    const { data: already } = await db.from("notifications").select("user_id").eq("kind", "dividende").eq("title", title).in("user_id", holders);
    const done = new Set((already ?? []).map((n) => n.user_id));
    const demo = d.source_type === "demo" ? " (données de démonstration)" : "";
    const rows = holders
      .filter((uid) => !done.has(uid))
      .map((user_id) => ({
        user_id,
        kind: "dividende" as const,
        title,
        body: `Dividende de ${d.amount_per_share} FCFA brut par action${d.payment_date ? `, paiement prévu le ${d.payment_date.split("-").reverse().join("/")}` : ""}${demo}. Pour en bénéficier, les titres doivent être détenus avant la date de détachement. Vérifiez l'information auprès de la source officielle.`,
        link: "/dividendes",
      }));
    await insertInChunks(db, rows);
    sent += rows.length;
  }
  return { sent };
}

/**
 * Échéances des accès payants : rappels 30, 7 et 1 jour avant la fin, puis avis
 * d'expiration (notifications créées en base, une seule fois par étape), envoyés
 * aussi sur les appareils autorisés.
 */
export async function sendSubscriptionReminders(db: Service) {
  const { data: reminders, error } = await db.rpc("subscription_reminders");
  if (error) throw new Error(`rappels : ${error.message}`);
  const { data: expired, error: expireError } = await db.rpc("expire_subscriptions");
  if (expireError) throw new Error(`expiration : ${expireError.message}`);

  let pushed = 0;
  const gone: string[] = [];
  const send = async (userId: string, title: string, body: string) => {
    const targets = await subscriptionsOf(db, [userId]);
    if (!targets.length) return;
    const res = await deliverPush(targets, { title, body, url: "/profil/abonnement", tag: "abonnement" });
    pushed += res.sent;
    gone.push(...res.gone);
  };
  for (const r of reminders ?? []) {
    await send(
      r.user_id,
      r.stage === 1 ? `Votre accès ${r.plan_name} se termine demain` : `Votre accès ${r.plan_name} se termine dans ${r.stage} jours`,
      "Renouvelez-le pour garder l'Académie complète et toutes les fonctionnalités Premium.",
    );
  }
  for (const e of expired ?? []) {
    await send(e.user_id, `Votre accès ${e.plan_name} est arrivé à échéance`, "Renouvelez votre accès pour retrouver l'Académie complète. Vos données restent conservées.");
  }
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  return { reminders: reminders?.length ?? 0, expired: expired?.length ?? 0, push: pushed };
}
