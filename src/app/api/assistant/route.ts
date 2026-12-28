import { z } from "zod";
import { findNewsForQuestion } from "@/server/queries/news";
import { findLessonsForQuestion } from "@/server/queries/academy";
import { getLatestQuotes } from "@/server/queries/market";
import { getYearStats } from "@/server/queries/history";
import type { YearStats } from "@/lib/market/history";
import { quotesMentioned } from "@/lib/market/mentions";
import { getPortfolioOverview } from "@/server/queries/portfolio";
import { ASSISTANT_SYSTEM_PROMPT, buildUserContext, conversationTitle } from "@/lib/ai/prompts";
import { getAiProvider } from "@/lib/ai/provider";
import { AiProviderError } from "@/lib/ai/types";
import { getAiUsage } from "@/lib/ai/usage";
import { serverEnv } from "@/lib/env";
import { formatFCFA, todayISO } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 120;

const bodySchema = z.object({
  conversationId: z.uuid().nullish(),
  message: z.string().trim().min(1, "Message vide.").max(4000, "Message trop long (4 000 caractères maximum)."),
});

const HISTORY_LIMIT = 20;
const REFUSAL_TEXT =
  "Je ne peux pas répondre à cette demande. Je reste à votre disposition pour toute question sur la BRVM, l'investissement ou l'éducation financière.";

function json(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Assistant PILOT — réponse en flux (NDJSON : meta, delta, done, error).
 * La clé API reste côté serveur ; chaque utilisateur n'accède qu'à ses conversations (RLS).
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json(401, "Connectez-vous pour utiliser l'assistant.");

  const provider = getAiProvider();
  if (!provider) return json(503, "L'assistant PILOT n'est pas encore configuré sur cette plateforme.");

  let body: z.infer<typeof bodySchema>;
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "Requête invalide.");
    body = parsed.data;
  } catch {
    return json(400, "Requête invalide.");
  }

  if (!rateLimit(`ia:${user.id}`, 6, 60_000).ok) return json(429, "Vous envoyez des messages trop rapidement. Patientez quelques secondes.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, country, investor_level, ai_portfolio_access, suspended")
    .eq("id", user.id)
    .single();
  if (!profile || profile.suspended) return json(403, "Compte indisponible.");

  const usage = await getAiUsage(supabase);
  if (usage.locked) {
    const price = usage.access.essentielPlan ? ` (${formatFCFA(usage.access.essentielPlan.priceFcfa)} pour 12 mois)` : "";
    return json(403, `L'assistant PILOT est inclus dans l'offre Essentiel${price}, Premium et l'Accompagnement. Rendez-vous dans « Offres et abonnement » pour l'activer.`);
  }
  if (usage.remaining <= 0) {
    return json(429, `Vous avez atteint votre limite de ${usage.limit} questions aujourd'hui.${usage.premium ? "" : " Passez à Premium pour en poser davantage."}`);
  }

  // Conversation : existante (vérifiée par la RLS) ou nouvelle
  let conversationId = body.conversationId ?? null;
  let createdConversation = false;
  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (conversationId) {
    const { data: conv } = await supabase.from("ai_conversations").select("id").eq("id", conversationId).maybeSingle();
    if (!conv) return json(404, "Conversation introuvable.");
    const { data: msgs } = await supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_LIMIT);
    history = (msgs ?? []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  } else {
    const { data: conv, error } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: conversationTitle(body.message) })
      .select("id")
      .single();
    if (error || !conv) return json(500, "Impossible de créer la conversation.");
    conversationId = conv.id;
    createdConversation = true;
  }
  // L'historique doit commencer par un message utilisateur
  while (history.length && history[0].role !== "user") history.shift();

  const { data: userMessage, error: insertError } = await supabase
    .from("ai_messages")
    .insert({ conversation_id: conversationId, user_id: user.id, role: "user", content: body.message })
    .select("id")
    .single();
  if (insertError || !userMessage) return json(500, "Impossible d'enregistrer votre message.");

  // Contexte : portefeuille transmis UNIQUEMENT si l'utilisateur l'a autorisé
  let portfolio = null;
  if (profile.ai_portfolio_access) {
    const overview = await getPortfolioOverview().catch(() => null);
    if (overview) {
      const s = overview.summary;
      portfolio = {
        positions: s.positions
          .filter((p) => p.quantity > 0)
          .map((p) => ({
            symbol: overview.meta[p.securityId]?.symbol ?? "?",
            name: overview.meta[p.securityId]?.name ?? "",
            quantity: p.quantity,
            averageCost: p.averageCost,
            lastPrice: p.lastPrice,
            unrealizedPnlPct: p.unrealizedPnlPct,
          })),
        investedAmount: s.investedAmount,
        marketValue: s.marketValue,
        realizedPnl: s.realizedPnl,
        hasDemoPrices: overview.hasDemoPrices,
      };
    }
  }
  const [publications, lessons, allQuotes] = await Promise.all([
    findNewsForQuestion(body.message).catch(() => []),
    findLessonsForQuestion(body.message).catch(() => []),
    getLatestQuotes().catch(() => []),
  ]);
  const mentioned = quotesMentioned(body.message, allQuotes);
  // Plus haut, plus bas et variation sur un an des sociétés citées (cours réels uniquement)
  const real = mentioned.filter((q) => !q.isDemo).slice(0, 8);
  const years = real.length ? await getYearStats(real.map((q) => q.securityId), todayISO()).catch(() => new Map<string, YearStats>()) : new Map<string, YearStats>();
  const quotes = mentioned.map((q) => ({
    symbol: q.symbol,
    name: q.companyName,
    sector: q.sector,
    date: q.priceDate,
    close: q.close,
    changePct: q.changePct,
    ytdChangePct: q.ytdChangePct,
    per: q.per,
    netYield: q.netYield,
    suspended: q.suspended,
    isDemo: q.isDemo,
    year: years.get(q.securityId) ?? null,
  }));
  const context = buildUserContext({
    firstName: profile.full_name?.split(" ")[0] ?? null,
    country: profile.country,
    investorLevel: profile.investor_level,
    today: todayISO(),
    portfolio,
    publications,
    lessons,
    quotes,
  });

  const encoder = new TextEncoder();
  const convId = conversationId;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      send({ type: "meta", conversationId: convId, remaining: usage.remaining - 1, limit: usage.limit });
      let partial = "";
      try {
        const result = await provider.stream(
          { system: ASSISTANT_SYSTEM_PROMPT, context, messages: [...history, { role: "user", content: body.message }], maxTokens: 8000, effort: serverEnv().AI_EFFORT, signal: request.signal },
          (delta) => {
            partial += delta;
            send({ type: "delta", text: delta });
          },
        );
        let text = result.text;
        if (result.refused) {
          text = REFUSAL_TEXT;
          send({ type: "replace", text });
        } else if (result.truncated) {
          const note = "\n\n(Réponse interrompue : elle était trop longue. Demandez la suite si nécessaire.)";
          text += note;
          send({ type: "delta", text: note });
        }
        if (text.trim()) {
          await supabase.from("ai_messages").insert({
            conversation_id: convId,
            user_id: user.id,
            role: "assistant",
            content: text.slice(0, 40000),
            provider: result.provider,
            model: result.model,
            input_tokens: result.inputTokens,
            output_tokens: result.outputTokens,
          });
        }
        await supabase.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
        send({ type: "done" });
      } catch (error) {
        if (request.signal.aborted) {
          if (partial.trim()) {
            await supabase.from("ai_messages").insert({ conversation_id: convId, user_id: user.id, role: "assistant", content: `${partial}\n\n(Réponse interrompue.)`.slice(0, 40000), provider: provider.id, model: provider.model });
          }
        } else {
          const message = error instanceof AiProviderError ? error.message : "Une erreur est survenue. Réessayez dans un instant.";
          if (!(error instanceof AiProviderError)) console.error("[assistant]", error);
          // Échec du fournisseur : la question n'est pas décomptée du quota
          await supabase.from("ai_messages").delete().eq("id", userMessage.id);
          if (createdConversation) await supabase.from("ai_conversations").delete().eq("id", convId);
          send({ type: "error", message, conversationRemoved: createdConversation });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* flux déjà fermé (client parti) */
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
