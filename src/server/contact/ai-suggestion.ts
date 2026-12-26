import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildContactReplyContext,
  CONTACT_REPLY_SYSTEM_PROMPT,
  contactReplyUserMessage,
  normalizeContactSuggestion,
  type ContactReplyMember,
} from "@/lib/ai/contact-reply";
import { getAiProvider } from "@/lib/ai/provider";
import { AiProviderError } from "@/lib/ai/types";
import { firstNameOf } from "@/lib/contact/reply";
import { mailboxSettings } from "@/lib/email";
import type { Database } from "@/lib/supabase/database.types";
import { CONTACT_SUBJECT_LABEL, mailboxOf } from "@/lib/validation/contact";

type Result = { ok: true; text: string } | { ok: false; error: string };

/**
 * Rédige (assistant IA) et enregistre une suggestion de réponse pour un message de contact.
 * `supabase` : client administrateur (action « Nouvelle suggestion ») ou client de service
 * (rédaction automatique à la réception du message). Rien n'est envoyé au destinataire ici.
 */
export async function generateContactSuggestion(supabase: SupabaseClient<Database>, messageId: string, signal?: AbortSignal): Promise<Result> {
  const ai = getAiProvider();
  if (!ai) return { ok: false, error: "L'assistant IA n'est pas configuré sur ce serveur : écrivez la réponse vous-même." };

  const { data: m } = await supabase.from("contact_messages").select("id, name, subject, message, user_id").eq("id", messageId).maybeSingle();
  if (!m) return { ok: false, error: "Message introuvable." };

  const [{ data: plans }, member] = await Promise.all([
    supabase.from("subscription_plans").select("name, price_fcfa, billing_period, features").eq("is_active", true).order("position"),
    m.user_id ? memberStatus(supabase, m.user_id) : Promise.resolve(null),
  ]);
  const firstName = firstNameOf(m.name);
  const boxes = mailboxSettings();
  const context = buildContactReplyContext({
    today: new Date().toISOString().slice(0, 10),
    mailboxes: { current: mailboxOf(m.subject), support: boxes.support.address, contact: boxes.contact.address },
    firstName,
    subjectLabel: CONTACT_SUBJECT_LABEL[m.subject] ?? "Autre",
    plans: (plans ?? []).map((p) => ({ name: p.name, priceFcfa: p.price_fcfa, billingPeriod: p.billing_period, features: p.features ?? [] })),
    member,
  });

  try {
    const result = await ai.complete({
      system: CONTACT_REPLY_SYSTEM_PROMPT,
      context,
      messages: [{ role: "user", content: contactReplyUserMessage(m.message) }],
      maxTokens: 3000,
      effort: "low",
      signal,
    });
    if (result.refused) return { ok: false, error: "L'assistant IA n'a pas proposé de réponse pour ce message : écrivez-la vous-même." };
    if (result.truncated) return { ok: false, error: "La suggestion de l'assistant IA était incomplète. Cliquez sur « Suggestion de l'IA » pour réessayer." };
    const text = normalizeContactSuggestion(result.text, firstName);
    if (!text) return { ok: false, error: "La suggestion de l'assistant IA est vide. Réessayez ou écrivez la réponse vous-même." };
    const { error } = await supabase.from("contact_messages").update({ ai_suggestion: text, ai_suggested_at: new Date().toISOString() }).eq("id", m.id);
    if (error) console.error("[contact] suggestion IA non enregistrée", error.message);
    return { ok: true, text };
  } catch (error) {
    if (error instanceof AiProviderError) return { ok: false, error: error.message };
    if (error instanceof Error && error.name === "AbortError") return { ok: false, error: "L'assistant IA a mis trop de temps à répondre. Réessayez." };
    console.error("[contact] suggestion IA impossible", error instanceof Error ? error.message : error);
    return { ok: false, error: "Suggestion impossible pour le moment. Réessayez dans un instant." };
  }
}

/** Statut du compte de l'expéditeur (accès en cours, demandes en attente, échéances) : jamais de donnée de portefeuille. */
async function memberStatus(supabase: SupabaseClient<Database>, userId: string): Promise<ContactReplyMember | null> {
  const [{ data: profile }, { data: subs }] = await Promise.all([
    supabase.from("profiles").select("created_at").eq("id", userId).maybeSingle(),
    supabase
      .from("subscriptions")
      .select("status, ends_at, subscription_plans(name)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (!profile) return null;
  const rows = (subs ?? []).map((s) => ({ status: s.status, endsAt: s.ends_at, plan: s.subscription_plans?.name ?? "Offre" }));
  const now = Date.now();
  return {
    createdAt: profile.created_at,
    active: rows.filter((r) => r.status === "active" && (!r.endsAt || Date.parse(r.endsAt) > now)).map((r) => ({ plan: r.plan, endsAt: r.endsAt })),
    pending: rows.filter((r) => r.status === "en_attente").map((r) => r.plan),
    expired: rows
      .filter((r) => r.status === "expiree" || (r.status === "active" && r.endsAt && Date.parse(r.endsAt) <= now))
      .slice(0, 3)
      .map((r) => ({ plan: r.plan, endedAt: r.endsAt })),
  };
}
