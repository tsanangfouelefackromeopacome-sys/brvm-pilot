import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const getPlans = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("subscription_plans").select("*").eq("is_active", true).order("position");
  return data ?? [];
});

export const getProduct = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("ebook_products").select("*").eq("slug", slug).eq("is_active", true).maybeSingle();
  return data;
});

export const EBOOK_SLUG = "la-brvm-pour-les-nuls";
export const COACHING_SLUG = "accompagnement-premier-investissement";

export type FaqItem = { q: string; a: string };
export type Testimonial = { nom: string; texte: string; autorise: boolean };

export function parseFaq(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is FaqItem => typeof x?.q === "string" && typeof x?.a === "string");
}

/** Seuls les témoignages authentiques ET autorisés sont affichés. */
export function parseAuthorizedTestimonials(value: unknown): Testimonial[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (x): x is Testimonial => typeof x?.nom === "string" && typeof x?.texte === "string" && x?.autorise === true,
  );
}
