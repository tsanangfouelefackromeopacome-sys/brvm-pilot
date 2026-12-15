import { z } from "zod";
import { publicEmail, publicWebsite } from "@/lib/news/official/amf";

/**
 * Corrections d'un acteur agréé par l'administrateur. Champ vide = la valeur publiée par l'AMF-UMOA
 * est utilisée. Mêmes règles que pour la liste officielle : site en https, e-mail de la société
 * (pas de messagerie gratuite ni d'adresse au nom d'une personne).
 */
export const actorCorrectionSchema = z
  .object({
    website: z
      .string()
      .trim()
      .max(200, { error: "Adresse trop longue." })
      .transform((v, ctx) => {
        if (!v) return null;
        const url = publicWebsite(v);
        if (!url || /\s/.test(v)) {
          ctx.addIssue({ code: "custom", message: "Adresse de site invalide (exemple : https://www.societe.com)." });
          return z.NEVER;
        }
        if (!url.startsWith("https://") || /^http:\/\//i.test(v)) {
          ctx.addIssue({ code: "custom", message: "Seuls les sites sécurisés (https://) sont acceptés." });
          return z.NEVER;
        }
        return url;
      }),
    websiteHidden: z.boolean(),
    email: z
      .string()
      .trim()
      .max(120, { error: "Adresse trop longue." })
      .transform((v, ctx) => {
        if (!v) return null;
        const email = publicEmail(v);
        if (!email || email !== v.toLowerCase()) {
          ctx.addIssue({
            code: "custom",
            message: "Indiquez une seule adresse de la société (pas de gmail, yahoo… ni d'adresse au nom d'une personne).",
          });
          return z.NEVER;
        }
        return email;
      }),
    phone: z
      .string()
      .trim()
      .max(80, { error: "80 caractères au plus." })
      .transform((v, ctx) => {
        const phone = v.replace(/\s+/g, " ");
        if (!phone) return null;
        if (!/^[0-9+().,;/ -]{6,80}$/.test(phone) || phone.replace(/\D/g, "").length < 6) {
          ctx.addIssue({ code: "custom", message: "Chiffres, espaces et + ( ) - / ; uniquement (au moins 6 chiffres)." });
          return z.NEVER;
        }
        return phone;
      }),
    headOffice: z
      .string()
      .trim()
      .max(240, { error: "240 caractères au plus." })
      .transform((v, ctx) => {
        const address = v.replace(/\s+/g, " ");
        if (!address) return null;
        if (address.length < 3 || /[<>]/.test(address)) {
          ctx.addIssue({ code: "custom", message: "Adresse invalide." });
          return z.NEVER;
        }
        return address;
      }),
  })
  // Masquer le site officiel n'a de sens que sans site corrigé
  .transform((v) => ({ ...v, websiteHidden: v.website ? false : v.websiteHidden }));

export type ActorCorrectionInput = z.input<typeof actorCorrectionSchema>;
export type ActorCorrectionValues = z.output<typeof actorCorrectionSchema>;
