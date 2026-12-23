import { brokerShortName, matchBroker, normalizeBroker, type BrokerRef } from "@/lib/brokers/match";
import type { FeeSchedule } from "./fees";

/**
 * Choix du tarif servant à pré-remplir les frais d'une opération, du plus fiable au moins fiable :
 *  1. le tarif enregistré par l'utilisateur pour cette SGI (saisi ou lu sur sa fiche) ;
 *  2. la grille officielle de la SGI (document publié par la SGI, renseigné par l'administrateur) ;
 *  3. le taux déduit de ses opérations déjà saisies chez cette SGI.
 * Sans aucun de ces éléments, rien n'est pré-rempli.
 */

export interface FeeSources {
  brokers: BrokerRef[];
  official: Record<string, { schedule: FeeSchedule; sourceLabel: string; sourceUrl: string | null }>;
  mine: { id: string; brokerName: string; marketActorId: string | null; schedule: FeeSchedule; source: "saisie" | "fiche_importee"; isDefault: boolean }[];
  deduced: { key: string; brokerName: string; buyPct: number | null; sellPct: number | null; count: number }[];
}

export interface ResolvedFees {
  schedule: FeeSchedule;
  origin: "mine" | "officiel" | "deduit";
  label: string;
  sourceUrl?: string | null;
  tariffId?: string;
}

export function resolveFeeSchedule(brokerInput: string | null | undefined, src: FeeSources): ResolvedFees | null {
  const input = brokerInput?.trim();
  if (!input) return null;
  const actor = matchBroker(input, src.brokers);
  const key = normalizeBroker(input);
  const short = brokerShortName(actor?.name ?? input);

  const mine = src.mine.find((m) => (actor && m.marketActorId === actor.id) || normalizeBroker(m.brokerName) === key || (actor && normalizeBroker(m.brokerName) === normalizeBroker(actor.name)));
  if (mine) return { schedule: mine.schedule, origin: "mine", label: mine.source === "fiche_importee" ? `votre tarif ${short} (lu sur votre fiche)` : `votre tarif ${short}`, tariffId: mine.id };

  const official = actor ? src.official[actor.id] : undefined;
  if (official) return { schedule: official.schedule, origin: "officiel", label: `grille officielle de ${short}`, sourceUrl: official.sourceUrl };

  const d = src.deduced.find((x) => x.key === actor?.id || x.key === key);
  if (d) {
    const buy = d.buyPct ?? d.sellPct!;
    const sell = d.sellPct ?? d.buyPct!;
    return {
      schedule: { mode: "global", buyPct: buy, sellPct: sell, minCommission: null, taxPct: 0 },
      origin: "deduit",
      label: `déduit de ${d.count > 1 ? `vos ${d.count} opérations` : "votre opération"} chez ${short}`,
    };
  }
  return null;
}
