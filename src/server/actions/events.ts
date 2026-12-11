"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  eventType: z.enum(["vue_contenu", "clic_ebook", "clic_abonnement", "partage", "clic_accompagnement"]),
  entityType: z.string().max(40).optional(),
  entityId: z.string().max(80).optional(),
});

/** Enregistre un événement d'usage (statistiques agrégées de l'administration). */
export async function trackEventAction(input: z.infer<typeof schema>) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return;
  const limit = rateLimit(await clientKey("event"), 60, 60_000);
  if (!limit.ok) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  await supabase.from("app_events").insert({
    event_type: parsed.data.eventType,
    entity_type: parsed.data.entityType ?? null,
    entity_id: parsed.data.entityId ?? null,
    user_id: user?.id ?? null,
  });
}
