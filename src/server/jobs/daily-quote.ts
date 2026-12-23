import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { FOUNDER } from "@/lib/content/founder";
import { getAiProvider } from "@/lib/ai/provider";
import type { AiProvider } from "@/lib/ai/types";
import type { Database } from "@/lib/supabase/database.types";
import { QUOTE_CATEGORIES } from "@/lib/validation/cms";

type Service = SupabaseClient<Database>;
type Category = (typeof QUOTE_CATEGORIES)[number];

/** Thème suggéré selon le jour, pour varier les citations au fil de la semaine */
export function themeOfDay(dayIndex: number): Category {
  return QUOTE_CATEGORIES[((dayIndex % QUOTE_CATEGORIES.length) + QUOTE_CATEGORIES.length) % QUOTE_CATEGORIES.length];
}

/** Comparaison de deux textes sans tenir compte de la casse, des accents ni de la ponctuation */
export function normalizeQuote(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();
}

const SYSTEM = `Tu rédiges la citation du jour de BRVM PILOT, application éducative francophone sur la Bourse Régionale des Valeurs Mobilières (BRVM, zone UEMOA). Les citations sont publiées sous la signature de ${FOUNDER.name}, formateur et investisseur, qui a validé ce principe.

Règles impératives :
- Citation ORIGINALE, en français : jamais la reprise, la traduction ou la paraphrase d'une citation connue.
- Entre 40 et 180 caractères, une ou deux phrases, ton inspirant, simple et concret.
- Thèmes : investissement à long terme, patience, discipline, épargne, éducation financière, motivation ; contexte africain et UEMOA bienvenu (tontine, mobile money, BRVM, actionnaire, dividende, SGI…).
- Aucun chiffre, aucun pourcentage, aucun montant, aucun nom de société cotée.
- Aucun conseil d'achat ou de vente, aucune promesse de gain : rester éducatif.
- Ne répète pas une idée déjà présente dans la liste des citations récentes.

Réponds UNIQUEMENT par un objet JSON : {"texte": "...", "expressions": ["..."], "theme": "..."}
- "expressions" : 1 ou 2 extraits EXACTS du texte (mots importants à mettre en couleur sur l'image).
- "theme" : un de ${QUOTE_CATEGORIES.join(", ")}.`;

const generatedSchema = z.object({
  texte: z
    .string()
    .trim()
    .min(40)
    .max(200)
    .refine((t) => !/\d/.test(t), "pas de chiffres"),
  expressions: z.array(z.string().trim().min(2).max(80)).max(4).default([]),
  theme: z.enum(QUOTE_CATEGORIES).catch("investissement"),
});

export type GeneratedQuote = { text: string; highlights: string[]; category: Category };

/** Lit et contrôle la réponse de l'assistant (JSON) ; null si elle ne respecte pas les règles. */
export function parseGeneratedQuote(raw: string, recent: readonly string[]): GeneratedQuote | null {
  const json = /\{[\s\S]*\}/.exec(raw)?.[0];
  if (!json) return null;
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  const parsed = generatedSchema.safeParse(value);
  if (!parsed.success) return null;
  const text = parsed.data.texte.replace(/\s+/g, " ").replace(/[“”]/g, "").trim();
  if (/\b(achetez|vendez|achete[rz]?|vend(re|ez))\b.*\b[A-Z]{3,}\b/.test(text)) return null;
  const key = normalizeQuote(text);
  if (recent.some((r) => normalizeQuote(r) === key)) return null;
  const highlights = parsed.data.expressions.filter((h) => text.includes(h)).slice(0, 2);
  return { text, highlights, category: parsed.data.theme };
}

async function generateWithAi(ai: AiProvider, db: Service, theme: Category): Promise<GeneratedQuote | null> {
  const { data: recentRows } = await db.from("quotes").select("text").order("created_at", { ascending: false }).limit(60);
  const recent = (recentRows ?? []).map((r) => r.text);
  const result = await ai.complete({
    system: SYSTEM,
    context: `Citations récentes à ne pas répéter :\n${recent.slice(0, 40).map((t) => `- ${t}`).join("\n")}`,
    messages: [{ role: "user", content: `Rédige la citation du jour. Thème suggéré : ${theme}.` }],
    maxTokens: 4000,
    effort: "low",
    signal: AbortSignal.timeout(45_000),
  });
  if (result.refused || result.truncated) return null;
  return parseGeneratedQuote(result.text, recent);
}

/**
 * Citation du jour publiée automatiquement chaque matin (signée du fondateur) :
 * 1. une citation déjà programmée ce jour par l'administrateur reste prioritaire ;
 * 2. sinon, si l'assistant IA est configuré, il en rédige une nouvelle (contrôlée) ;
 * 3. sinon, la suivante de la réserve de citations originales est publiée.
 * Réserve épuisée et pas d'IA : la rotation des citations publiées prend le relais.
 */
export async function ensureQuoteOfTheDay(db: Service, today: string, dayIndex: number) {
  const { data: existing } = await db.from("quotes").select("id, origin").eq("scheduled_for", today).maybeSingle();
  if (existing) return { source: "programmee", id: existing.id };

  const ai = getAiProvider();
  if (ai) {
    try {
      const generated = await generateWithAi(ai, db, themeOfDay(dayIndex));
      if (generated) {
        const { data, error } = await db
          .from("quotes")
          .insert({
            text: generated.text,
            highlights: generated.highlights,
            category: generated.category,
            author_name: FOUNDER.name,
            author_verified: true,
            source_label: FOUNDER.sourceLabel,
            is_published: true,
            scheduled_for: today,
            origin: "ia",
          })
          .select("id")
          .single();
        if (!error && data) return { source: "ia", id: data.id };
        if (error?.code === "23505") return { source: "programmee" };
      }
    } catch (error) {
      // IA indisponible : la réserve prend le relais
      console.error("[citation du jour] rédaction par l'IA impossible", error instanceof Error ? error.message : error);
    }
  }

  const { data: next } = await db
    .from("quotes")
    .select("id")
    .eq("origin", "banque")
    .eq("is_published", false)
    .is("scheduled_for", null)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!next) return { source: "rotation" };
  const { error } = await db.from("quotes").update({ is_published: true, scheduled_for: today }).eq("id", next.id).is("scheduled_for", null);
  if (error && error.code !== "23505") throw new Error(`réserve : ${error.message}`);
  return { source: "reserve", id: next.id };
}
