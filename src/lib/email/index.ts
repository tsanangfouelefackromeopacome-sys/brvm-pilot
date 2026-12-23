import "server-only";
import { serverEnv } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Adaptateur d'e-mails applicatifs.
 * - console : n'envoie rien, journalise seulement l'objet (développement).
 * - resend  : envoi réel via l'API Resend (RESEND_API_KEY côté serveur).
 * Les e-mails d'authentification (confirmation, mot de passe) sont gérés par Supabase Auth.
 */
export async function sendEmail(message: EmailMessage): Promise<{ sent: boolean }> {
  const env = serverEnv();
  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY) {
      console.warn("[email] EMAIL_PROVIDER=resend mais RESEND_API_KEY est absente : e-mail non envoyé.");
      return { sent: false };
    }
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [message.to],
          ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
          subject: message.subject,
          text: message.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) console.error("[email] envoi refusé par Resend", res.status);
      return { sent: res.ok };
    } catch (error) {
      console.error("[email] envoi impossible", error instanceof Error ? error.message : error);
      return { sent: false };
    }
  }
  // Mode console : aucune donnée personnelle complète dans les journaux
  console.info(`[email:console] « ${message.subject} » → ${message.to.replace(/^(.).*(@.*)$/, "$1***$2")}`);
  return { sent: false };
}
