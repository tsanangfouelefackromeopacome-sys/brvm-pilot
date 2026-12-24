import { brokerShortName, matchBroker, normalizeBroker, type BrokerRef } from "@/lib/brokers/match";
import type { FeeSchedule } from "./fees";
import type { OfficialTariff } from "./sgi-grid";

export type { OfficialTariff };

/**
 * Choix du tarif servant à pré-remplir les frais d'une opération, du plus fiable au moins fiable :
 *  1. le tarif enregistré par l'utilisateur pour cette SGI (saisi ou lu sur sa fiche) ;
 *  2. la grille officielle de la SGI (décision d'homologation de l'AMF-UMOA ou document de la SGI) ;
 *  3. le taux déduit de ses opérations déjà saisies chez cette SGI.
 * Quand la grille ne donne qu'un plafond (« 1 % maximum ») ou une fourchette, le taux déduit des
 * opérations de l'utilisateur passe avant : c'est ce que sa SGI lui facture réellement.
 * Sans aucun de ces éléments, rien n'est pré-rempli.
 */
export interface FeeSources {
  brokers: BrokerRef[];
  official: Record<string, OfficialTariff>;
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
  const d = src.deduced.find((x) => x.key === actor?.id || x.key === key);
  if (official && !(official.isMax && d)) {
    return { schedule: official.schedule, origin: "officiel", label: official.isMax ? `le plafond homologué de ${short}` : `la grille officielle de ${short}`, sourceUrl: official.sourceUrl };
  }
  if (d) {
    const buy = d.buyPct ?? d.sellPct!;
    const sell = d.sellPct ?? d.buyPct!;
    return {
      schedule: { mode: "global", buyPct: buy, sellPct: sell, minCommission: null, taxPct: 0 },
      origin: "deduit",
      label: `le taux de ${d.count > 1 ? `vos ${d.count} opérations` : "votre opération"} chez ${short}`,
    };
  }
  return null;
}

/** Grille publiée de la SGI saisie (affichée même quand un autre tarif sert au calcul). */
export function officialTariffFor(brokerInput: string | null | undefined, src: Pick<FeeSources, "brokers" | "official">) {
  const input = brokerInput?.trim();
  if (!input) return null;
  const actor = matchBroker(input, src.brokers);
  const tariff = actor ? src.official[actor.id] : undefined;
  return actor && tariff ? { actorId: actor.id, name: actor.name, shortName: brokerShortName(actor.name), tariff } : null;
}
