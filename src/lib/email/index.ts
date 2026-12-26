import "server-only";
import { emailAddressOf } from "@/lib/contact/reply";
import { serverEnv } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  /** Version mise en forme (facultative) ; `text` reste la version de secours */
  html?: string;
  /** Expéditeur propre à cet e-mail (par défaut EMAIL_FROM) */
  from?: string;
  /** Adresse de réponse propre à cet e-mail (par défaut EMAIL_REPLY_TO) */
  replyTo?: string;
}

export interface EmailResult {
  sent: boolean;
  /** Identifiant de l'e-mail chez le prestataire */
  id?: string;
  /** Raison exacte d'un échec, lisible par l'administrateur (jamais de donnée secrète) */
  error?: string;
}

/**
 * Adaptateur d'e-mails applicatifs.
 * - console : n'envoie rien, journalise seulement l'objet (développement).
 * - resend  : envoi réel via l'API Resend (RESEND_API_KEY côté serveur).
 * Les e-mails d'authentification (confirmation, mot de passe) sont gérés par Supabase Auth.
 */
export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const env = serverEnv();
  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY) {
      console.warn("[email] EMAIL_PROVIDER=resend mais RESEND_API_KEY est absente : e-mail non envoyé.");
      return { sent: false, error: "La clé du service d'e-mails (RESEND_API_KEY) est absente." };
    }
    const replyTo = message.replyTo ?? env.EMAIL_REPLY_TO;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: message.from ?? env.EMAIL_FROM,
          to: [message.to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject: message.subject,
          text: message.text,
          ...(message.html ? { html: message.html } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await res.json().catch(() => null)) as { id?: unknown; message?: unknown } | null;
      if (!res.ok) {
        const reason = typeof payload?.message === "string" ? payload.message.slice(0, 240) : null;
        console.error("[email] envoi refusé par Resend", res.status, reason ?? "");
        return { sent: false, error: `Envoi refusé par le service d'e-mails (${res.status})${reason ? ` : ${reason}` : "."}` };
      }
      return { sent: true, id: typeof payload?.id === "string" ? payload.id.slice(0, 120) : undefined };
    } catch (error) {
      console.error("[email] envoi impossible", error instanceof Error ? error.message : error);
      return { sent: false, error: "Le service d'e-mails ne répond pas. Réessayez dans quelques instants." };
    }
  }
  // Mode console : aucune donnée personnelle complète dans les journaux
  console.info(`[email:console] « ${message.subject} » → ${message.to.replace(/^(.).*(@.*)$/, "$1***$2")}`);
  return { sent: false, error: "Aucun service d'e-mails n'est configuré (EMAIL_PROVIDER=console) : rien n'a été envoyé." };
}

export interface MailboxSender {
  /** Expéditeur complet (ex. « BRVM PILOT - Service client <support@brvmpilot.com> ») */
  from: string;
  /** Adresse qui reçoit les réponses du destinataire (la même boîte) */
  address: string | null;
}

/**
 * Deux adresses, deux rôles :
 * - support (EMAIL_SUPPORT_FROM) : assistance utilisateurs ;
 * - contact (EMAIL_CONTACT_FROM, sinon « BRVM PILOT <EMAIL_REPLY_TO> ») : communication générale.
 * Chaque réponse revient sur l'adresse qui l'a envoyée. `ready` : un envoi réel est possible.
 */
export function mailboxSettings(): { support: MailboxSender; contact: MailboxSender; ready: boolean } {
  const env = serverEnv();
  const contactAddress = env.EMAIL_CONTACT_FROM ? emailAddressOf(env.EMAIL_CONTACT_FROM) : (env.EMAIL_REPLY_TO ?? env.LEGAL_CONTACT_EMAIL ?? null);
  const supportAddress = env.EMAIL_SUPPORT_FROM ? emailAddressOf(env.EMAIL_SUPPORT_FROM) : contactAddress;
  return {
    support: { from: env.EMAIL_SUPPORT_FROM || env.EMAIL_FROM, address: supportAddress },
    contact: { from: env.EMAIL_CONTACT_FROM || (contactAddress ? `BRVM PILOT <${contactAddress}>` : env.EMAIL_FROM), address: contactAddress },
    ready: env.EMAIL_PROVIDER === "resend" && Boolean(env.RESEND_API_KEY),
  };
}
