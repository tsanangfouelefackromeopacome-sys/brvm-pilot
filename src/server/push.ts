import "server-only";
import webpush from "web-push";

/**
 * Notifications du navigateur (Web Push, protocole standard et gratuit).
 * Clés VAPID : NEXT_PUBLIC_VAPID_PUBLIC_KEY (publique par conception) et
 * VAPID_PRIVATE_KEY (secrète, côté serveur uniquement). Sans elles, rien n'est envoyé.
 */
export interface PushTarget {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Chemin interne ouvert au toucher de la notification */
  url: string;
  /** Regroupe les notifications du même sujet (la plus récente remplace l'ancienne) */
  tag: string;
  /** Petite image ronde dans le coin (chemin interne), sinon l'icône de l'application */
  icon?: string;
  /** Grande image sous le texte (chemin interne ; affichée par Android, ignorée par iPhone) */
  image?: string;
}

export interface PushResult {
  sent: number;
  failed: number;
  /** Abonnements expirés ou révoqués, à supprimer */
  gone: string[];
  configured: boolean;
}

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const subject = process.env.VAPID_SUBJECT || (site.startsWith("https://") ? site : "");
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}

export function pushConfigured() {
  return vapid() !== null;
}

export async function deliverPush(targets: PushTarget[], payload: PushPayload): Promise<PushResult> {
  const details = vapid();
  if (!details) return { sent: 0, failed: 0, gone: [], configured: false };
  const body = JSON.stringify(payload);
  const result: PushResult = { sent: 0, failed: 0, gone: [], configured: true };

  for (let i = 0; i < targets.length; i += 25) {
    const batch = targets.slice(i, i + 25);
    const settled = await Promise.allSettled(
      batch.map((t) =>
        webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, body, {
          vapidDetails: details,
          TTL: 12 * 3600,
          urgency: "normal",
          topic: payload.tag,
          timeout: 10_000,
        }),
      ),
    );
    settled.forEach((r, j) => {
      if (r.status === "fulfilled") result.sent += 1;
      else {
        const status = (r.reason as { statusCode?: number } | null)?.statusCode;
        if (status === 404 || status === 410) result.gone.push(batch[j].id);
        else result.failed += 1;
      }
    });
  }
  return result;
}
