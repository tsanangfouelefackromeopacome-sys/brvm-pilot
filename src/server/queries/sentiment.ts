import type { Opinion, SentimentCounts } from "@/lib/market/sentiment";
import { SENTIMENT_DAYS } from "@/lib/market/sentiment";
import { createClient } from "@/lib/supabase/server";

/** Total des avis (fonction de la base, sans donnée personnelle) et l'avis du membre connecté. */
export async function getSentiment(
  securityId: string,
): Promise<{
  counts: SentimentCounts;
  mine: { opinion: Opinion; until: string } | null;
}> {
  const supabase = await createClient();
  const [{ data: agg }, { data: own }] = await Promise.all([
    supabase.rpc("stock_sentiment", { p_security: securityId }),
    supabase
      .from("stock_sentiments")
      .select("opinion, updated_at")
      .eq("security_id", securityId)
      .maybeSingle(),
  ]);
  const row = agg?.[0];
  const counts: SentimentCounts = {
    achat: row?.achat ?? 0,
    conserver: row?.conserver ?? 0,
    vente: row?.vente ?? 0,
  };
  const until = own
    ? new Date(Date.parse(own.updated_at) + SENTIMENT_DAYS * 86_400_000)
    : null;
  return {
    counts,
    mine:
      own && until && until.getTime() > Date.now()
        ? {
            opinion: own.opinion as Opinion,
            until: until.toISOString().slice(0, 10),
          }
        : null,
  };
}
