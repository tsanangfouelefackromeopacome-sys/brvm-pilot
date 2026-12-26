"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildReplyHtml, buildReplyText, emailAddressOf } from "@/lib/contact/reply";
import { mailboxSettings, sendEmail } from "@/lib/email";
import { formatDateTime } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { emailSiteUrl } from "@/lib/site";
import { contactReplySchema, type ContactReplyInput } from "@/lib/validation/contact";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { generateContactSuggestion } from "@/server/contact/ai-suggestion";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };
const idSchema = z.uuid();
const statusSchema = z.enum(["nouveau", "traite", "archive"]);

export async function setContactStatusAction(id: string, status: "nouveau" | "traite" | "archive"): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success || !statusSchema.safeParse(status).success) return { ok: false, error: "Requête invalide." };
  const handled = status === "nouveau" ? { handled_by: null, handled_at: null } : { handled_by: ctx.userId, handled_at: new Date().toISOString() };
  const { error } = await ctx.supabase.from("contact_messages").update({ status, ...handled }).eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  await logAdminAction(ctx, `contact_${status}`, "contact_message", id);
  revalidatePath("/admin", "layout");
  return { ok: true, message: status === "traite" ? "Message marqué comme traité." : status === "archive" ? "Message archivé." : "Message remis à traiter." };
}

export async function deleteContactMessageAction(id: string): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Message invalide." };
  const { data, error } = await ctx.supabase.from("contact_messages").delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "Suppression impossible." };
  await logAdminAction(ctx, "contact_supprime", "contact_message", id);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Message supprimé." };
}

/**
 * Réponse à un message de contact, écrite et envoyée depuis l'administration.
 * Envoi depuis support@ (assistance) ou contact@ (communication générale), au choix de l'administrateur
 * (proposé selon l'objet du message) ; les réponses du destinataire reviennent sur la même adresse.
 * La réponse n'est enregistrée qu'une fois acceptée par le service d'e-mails : aucun envoi n'est simulé.
 */
export async function replyContactMessageAction(input: ContactReplyInput): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = contactReplySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez la réponse.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const { messageId, mailbox, subject, body, signature, quoteOriginal, markHandled } = parsed.data;

  // Garde-fou contre les doubles envois (double clic, rechargement)
  const limit = rateLimit(`contact-reponse:${ctx.userId}`, 20, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: `Trop de réponses envoyées d'affilée. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} min.` };

  const { data: m } = await ctx.supabase
    .from("contact_messages")
    .select("id, name, email, message, status, created_at")
    .eq("id", messageId)
    .maybeSingle();
  if (!m) return { ok: false, error: "Message introuvable (déjà supprimé ?)." };

  const sender = mailboxSettings()[mailbox];
  const content = {
    subject,
    body,
    signature,
    brand: { siteUrl: emailSiteUrl(), contactEmail: sender.address },
    original: quoteOriginal ? { name: m.name, dateLabel: formatDateTime(m.created_at), message: m.message } : null,
  };
  const text = buildReplyText(content);
  const result = await sendEmail({ to: m.email, subject, text, html: buildReplyHtml(content), from: sender.from, replyTo: sender.address ?? undefined });
  if (!result.sent) return { ok: false, error: result.error ?? "La réponse n'a pas pu être envoyée." };

  const { error: saveError } = await ctx.supabase.from("contact_replies").insert({
    message_id: m.id,
    admin_id: ctx.userId,
    to_email: m.email,
    from_email: emailAddressOf(sender.from),
    subject,
    body: text,
    signature,
    provider_id: result.id ?? null,
  });
  if (saveError) console.error("[contact] réponse envoyée mais non enregistrée", saveError.message);

  let moved = false;
  if (markHandled && m.status !== "traite") {
    const { error } = await ctx.supabase
      .from("contact_messages")
      .update({ status: "traite", handled_by: ctx.userId, handled_at: new Date().toISOString() })
      .eq("id", m.id);
    moved = !error;
  }
  // Journal : ni le texte ni l'adresse du destinataire
  await logAdminAction(ctx, "contact_reponse", "contact_message", m.id, { adresse: mailbox, citation: quoteOriginal, traite: markHandled });
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: saveError
      ? "Réponse envoyée, mais l'historique n'a pas pu être enregistré."
      : `Réponse envoyée à ${m.email}.${moved ? " Le message est classé dans « Traités »." : ""}`,
  };
}

/**
 * Suggestion de réponse rédigée par l'assistant IA (à la demande : message sans suggestion, ou « Nouvelle suggestion »).
 * Le texte remplit le formulaire ; rien n'est envoyé tant que l'administrateur n'a pas cliqué sur « Envoyer la réponse ».
 */
export async function suggestContactReplyAction(messageId: string): Promise<ActionResult<{ text: string }>> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  if (!idSchema.safeParse(messageId).success) return { ok: false, error: "Message invalide." };
  const limit = rateLimit(`contact-suggestion:${ctx.userId}`, 30, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: `Trop de suggestions demandées d'affilée. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} min.` };
  const res = await generateContactSuggestion(ctx.supabase, messageId, AbortSignal.timeout(45_000));
  if (!res.ok) return res;
  return { ok: true, message: "Suggestion de l'assistant IA prête : relisez-la avant d'envoyer.", data: { text: res.text } };
}
