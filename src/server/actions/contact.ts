"use server";

import { after } from "next/server";
import { mailboxSettings, sendEmail } from "@/lib/email";
import { legalInfo } from "@/lib/legal";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/site";
import { createServiceClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CONTACT_SUBJECT_LABEL, contactSchema, mailboxOf, type ContactInput } from "@/lib/validation/contact";
import { generateContactSuggestion } from "@/server/contact/ai-suggestion";
import { zodFieldErrors, type ActionResult } from "./types";

/** Enregistre un message de contact (visiteur ou membre). Lecture réservée à l'administration (RLS). */
export async function sendContactMessageAction(input: ContactInput): Promise<ActionResult> {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Vérifiez les champs du formulaire.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  // Robot détecté (champ piège rempli) : on n'enregistre rien.
  if (v.website) return { ok: true, message: "Message envoyé." };

  const limit = rateLimit(await clientKey("contact"), 3, 10 * 60_000);
  if (!limit.ok) return { ok: false, error: `Trop de messages envoyés. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} min.` };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Identifiant choisi ici : le visiteur n'a pas le droit de relire la ligne insérée
  const id = crypto.randomUUID();
  const { error } = await supabase.from("contact_messages").insert({
    id,
    name: v.name,
    email: v.email,
    subject: v.subject,
    message: v.message,
    user_id: user?.id ?? null,
  });
  if (error) return { ok: false, error: "L'envoi a échoué. Réessayez dans quelques instants." };

  // Alerte sur l'adresse qui traite cet objet : support@ (assistance) ou contact@ (communication générale), sans recopier le message
  const to = mailboxSettings()[mailboxOf(v.subject)].address ?? legalInfo().email;
  if (to) {
    await sendEmail({
      to,
      subject: `Nouveau message de contact — ${CONTACT_SUBJECT_LABEL[v.subject]}`,
      text: `Un nouveau message de contact attend une réponse.\n\nObjet : ${CONTACT_SUBJECT_LABEL[v.subject]}\n\nConsultez-le dans l'administration : ${siteUrl("/admin/messages")}`,
    });
  }
  // Après la réponse au visiteur : l'assistant IA prépare une suggestion de réponse pour l'administration
  after(async () => {
    try {
      const res = await generateContactSuggestion(createServiceClient(), id, AbortSignal.timeout(60_000));
      if (!res.ok) console.warn("[contact] suggestion IA non préparée :", res.error);
    } catch (e) {
      console.error("[contact] suggestion IA non préparée", e instanceof Error ? e.message : e);
    }
  });
  return { ok: true, message: "Message envoyé. Nous vous répondrons par e-mail." };
}
