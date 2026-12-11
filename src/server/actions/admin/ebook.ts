"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAdminContext, logAdminAction } from "@/server/admin/guard";
import { zodFieldErrors, type ActionResult } from "../types";

const DENIED: ActionResult = { ok: false, error: "Accès réservé aux administrateurs." };

const price = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, `${label} : nombre entier en FCFA.`)
    .transform(Number);

const productSchema = z
  .object({
    productId: z.uuid(),
    title: z.string().trim().min(3, "Titre : 3 caractères minimum.").max(160, "Titre : 160 caractères maximum."),
    subtitle: z.string().trim().max(300, "Sous-titre : 300 caractères maximum."),
    priceFcfa: price("Prix"),
    compareAtFcfa: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || /^\d{1,9}$/.test(v), "Prix barré : nombre entier en FCFA, ou vide.")
      .transform((v) => (v === null ? null : Number(v))),
    purchaseUrl: z
      .string()
      .trim()
      .max(500)
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || /^https:\/\/[^\s]+$/i.test(v), "Le lien d'achat doit commencer par https://"),
    fileInfo: z.string().trim().max(120, "Format : 120 caractères maximum."),
    isActive: z.boolean(),
  })
  .refine((v) => v.compareAtFcfa === null || v.compareAtFcfa > v.priceFcfa, {
    path: ["compareAtFcfa"],
    message: "Le prix barré doit être supérieur au prix de vente (ou laissé vide).",
  });

export async function updateProductAction(input: z.input<typeof productSchema>): Promise<ActionResult> {
  const ctx = await getAdminContext();
  if (!ctx) return DENIED;
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Valeurs invalides.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const { error } = await ctx.supabase
    .from("ebook_products")
    .update({
      title: v.title,
      subtitle: v.subtitle,
      price_fcfa: v.priceFcfa,
      compare_at_price_fcfa: v.compareAtFcfa,
      purchase_url: v.purchaseUrl,
      file_info: v.fileInfo,
      is_active: v.isActive,
    })
    .eq("id", v.productId);
  if (error) return { ok: false, error: "Enregistrement impossible." };
  await logAdminAction(ctx, "produit_modifie", "ebook_product", v.productId, { prix: v.priceFcfa, lien: Boolean(v.purchaseUrl), actif: v.isActive });
  revalidatePath("/ebook");
  revalidatePath("/admin/ebook");
  return { ok: true, message: "Produit mis à jour." };
}
