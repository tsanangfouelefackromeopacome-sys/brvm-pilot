import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { parseNotificationPreferences, type NotificationPreferences } from "@/lib/validation/profile";
import { displayAuthor } from "@/lib/content/constants";
import { FOUNDER, isFounderQuote, quoteCardPath, quotePagePath } from "@/lib/content/founder";
import { videoPlatformLabel } from "@/lib/content/videos";
import { dayNumber } from "@/server/queries/content";
import { deliverPush, type PushTarget } from "@/server/push";
import { perShareFactorSince, type SplitEvent } from "@/lib/finance/splits";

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

const frDate = (iso: string) => iso.split("-").reverse().join("/");
const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n).replace(/\u202f|\u00a0/g, " ")} FCFA`;

type DividendForAlert = {
  id: string;
  security_id: string;
  fiscal_year: number;
  amount_per_share: number | null;
  net_amount_per_share: number | null;
  withholding_rate: number | null;
  amount_note: string | null;
  ex_date: string | null;
  payment_date: string | null;
  source_type: string;
  securities: { symbol: string } | null;
};

/** « 1 740 FCFA net par action (brut 1 933 FCFA, IRVM 10 %) » — uniquement les montants connus. */
export function dividendAmountText(d: Pick<DividendForAlert, "amount_per_share" | "net_amount_per_share" | "withholding_rate" | "amount_note">) {
  const net = d.net_amount_per_share === null ? null : Number(d.net_amount_per_share);
  const gross = d.amount_per_share === null ? null : Number(d.amount_per_share);
  const extra = [gross !== null && net !== null ? `brut ${fcfa(gross)}` : null, d.withholding_rate !== null ? `IRVM ${String(Number(d.withholding_rate)).replace(".", ",")} %` : null].filter(Boolean);
  if (net !== null) return `${fcfa(net)} net par action${extra.length ? ` (${extra.join(", ")})` : ""}`;
  if (gross !== null) return `${fcfa(gross)} brut par action`;
  return d.amount_note ? `${d.amount_note} par action` : "montant indiqué dans l'avis officiel";
}

/** Revenu attendu pour un nombre d'actions : net si connu, sinon brut. */
function expectedText(d: DividendForAlert, shares: number) {
  const net = d.net_amount_per_share === null ? null : Number(d.net_amount_per_share);
  const gross = d.amount_per_share === null ? null : Number(d.amount_per_share);
  const per = net ?? gross;
  if (per === null) return "";
  return ` Pour vos ${new Intl.NumberFormat("fr-FR").format(shares).replace(/\u202f|\u00a0/g, " ")} actions : environ ${fcfa(Math.round(shares * per * 100) / 100)} ${net !== null ? "net" : "brut"}.`;
}

/** Détenteurs actuels d'un titre (parmi les utilisateurs qui acceptent les alertes) et leur nombre d'actions. */
async function holdersOf(db: Service, securityId: string, allowed: Set<string>) {
  const [{ data: tx }, { data: splitRows }] = await Promise.all([
    db.from("transactions").select("user_id, side, quantity, trade_date").eq("security_id", securityId),
    db.from("stock_splits").select("split_date, new_shares, old_shares").eq("security_id", securityId),
  ]);
  // Une opération saisie avant un fractionnement est convertie en actions actuelles
  const splits: SplitEvent[] = (splitRows ?? []).map((s) => ({ date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }));
  const held = new Map<string, number>();
  for (const t of tx ?? []) {
    const ratio = 1 / perShareFactorSince(splits, t.trade_date);
    held.set(t.user_id, (held.get(t.user_id) ?? 0) + (t.side === "achat" ? 1 : -1) * Number(t.quantity) * ratio);
  }
  return [...held].map(([uid, q]) => [uid, Math.round(q * 1e6) / 1e6] as [string, number]).filter(([uid, q]) => q > 0 && allowed.has(uid));
}

/**
 * Alertes dividendes pour les titres réellement détenus :
 *  1. annonce : un dividende vient d'être publié (enregistré depuis moins de 3 jours, paiement à venir) ;
 *  2. détachement dans les 7 prochains jours.
 * Le titre de la notification sert de clé de dédoublonnage. Le montant attendu est calculé
 * sur le nombre d'actions détenues par chacun.
 */
export async function sendDividendAlerts(db: Service, today: string) {
  const horizon = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const recent = new Date(Date.parse(`${today}T00:00:00Z`) - 3 * 86_400_000).toISOString();
  const columns = "id, security_id, fiscal_year, amount_per_share, net_amount_per_share, withholding_rate, amount_note, ex_date, payment_date, source_type, securities(symbol)";
  const [soon, announced] = await Promise.all([
    db.from("dividends").select(columns).gte("ex_date", today).lte("ex_date", horizon),
    db.from("dividends").select(columns).gte("created_at", recent).gte("payment_date", today).neq("source_type", "demo"),
  ]);
  if (soon.error) throw new Error(`dividendes : ${soon.error.message}`);
  if (announced.error) throw new Error(`dividendes : ${announced.error.message}`);
  const alerts: { d: DividendForAlert; title: string; body: (shares: number) => string }[] = [];
  for (const d of (announced.data ?? []) as DividendForAlert[]) {
    const symbol = d.securities?.symbol ?? "?";
    alerts.push({
      d,
      title: `Dividende annoncé : ${symbol} (exercice ${d.fiscal_year})`,
      body: (shares) =>
        `${dividendAmountText(d)}${d.ex_date ? `, détachement le ${frDate(d.ex_date)}` : ""}${d.payment_date ? `, paiement le ${frDate(d.payment_date)}` : ""}.${expectedText(d, shares)} Source : avis officiel de la BRVM.`,
    });
  }
  for (const d of (soon.data ?? []) as DividendForAlert[]) {
    const symbol = d.securities?.symbol ?? "?";
    const demo = d.source_type === "demo" ? " (données de démonstration)" : "";
    alerts.push({
      d,
      title: `Détachement du dividende ${symbol} le ${frDate(d.ex_date!)}`,
      body: (shares) =>
        `Dividende de ${dividendAmountText(d)}${d.payment_date ? `, paiement prévu le ${frDate(d.payment_date)}` : ""}${demo}.${expectedText(d, shares)} Pour en bénéficier, les titres doivent être détenus au plus tard la veille de la date de détachement. Vérifiez l'information auprès de la source officielle.`,
    });
  }
  if (!alerts.length) return { sent: 0 };

  const allowed = new Set(await recipients(db, "alertes_dividendes"));
  const holdersCache = new Map<string, [string, number][]>();
  let sent = 0;
  for (const a of alerts) {
    if (!holdersCache.has(a.d.security_id)) holdersCache.set(a.d.security_id, await holdersOf(db, a.d.security_id, allowed));
    const holders = holdersCache.get(a.d.security_id)!;
    if (!holders.length) continue;
    const { data: already } = await db.from("notifications").select("user_id").eq("kind", "dividende").eq("title", a.title).in("user_id", holders.map(([uid]) => uid));
    const done = new Set((already ?? []).map((n) => n.user_id));
    const rows = holders
      .filter(([uid]) => !done.has(uid))
      .map(([user_id, shares]) => ({ user_id, kind: "dividende" as const, title: a.title, body: a.body(shares), link: "/dividendes" }));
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
    const res = await deliverPush(targets, { title, body, url: "/abonnement", tag: "abonnement" });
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
