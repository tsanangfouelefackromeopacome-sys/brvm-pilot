import { z } from "zod";

/**
 * Services de notification des navigateurs acceptés (même liste que la contrainte
 * de la table push_subscriptions) : le serveur n'envoie jamais de requête ailleurs.
 */
export const PUSH_ENDPOINT_RE =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(1000).regex(PUSH_ENDPOINT_RE),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{20,200}={0,2}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{8,100}={0,2}$/),
  }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

/** Chemin interne sûr pour l'ouverture d'une notification. */
export function safeNotificationPath(value: unknown, fallback = "/tableau-de-bord"): string {
  return typeof value === "string" && /^\/(?!\/)[A-Za-z0-9/_?=&#%.-]*$/.test(value) ? value : fallback;
}
