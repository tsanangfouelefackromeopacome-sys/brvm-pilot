import { describe, expect, it } from "vitest";
import { officialTariffFor, resolveFeeSchedule, type FeeSources } from "./fee-context";

const detail = { mode: "detail" as const, buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0 };
const src: FeeSources = {
  brokers: [
    { id: "fgi", name: "FINANCE GESTION ET INTERMÉDIATION (FGI)" },
    { id: "eic", name: "ECOBANK INVESTMENT CORPORATION (EIC)" },
    { id: "hudson", name: "HUDSON & CIE" },
    { id: "nsia", name: "SGI NSIA CAPITAL (EX SGI NSIA FINANCES)" },
  ],
  official: {
    eic: { schedule: detail, sourceLabel: "Grille EIC", sourceUrl: "https://exemple.org/grille.pdf" },
    nsia: { schedule: detail, sourceLabel: "Décision AMF-UMOA", sourceUrl: null, isMax: true },
  },
  mine: [{ id: "t1", brokerName: "FINANCE GESTION ET INTERMÉDIATION (FGI)", marketActorId: "fgi", schedule: { ...detail, mode: "global" }, source: "fiche_importee", isDefault: true }],
  deduced: [
    { key: "hudson", brokerName: "Hudson", buyPct: 1.2, sellPct: null, count: 3 },
    { key: "eic", brokerName: "EIC", buyPct: 1.5, sellPct: 1.5, count: 1 },
    { key: "nsia", brokerName: "NSIA", buyPct: 0.85, sellPct: 0.9, count: 4 },
  ],
};

describe("resolveFeeSchedule", () => {
  it("1. tarif de l'utilisateur, quel que soit l'écriture du nom", () => {
    expect(resolveFeeSchedule("FGI", src)).toMatchObject({ origin: "mine", label: "votre tarif FGI (lu sur votre fiche)", tariffId: "t1" });
    expect(resolveFeeSchedule("Finance Gestion et Intermediation", src)?.origin).toBe("mine");
  });

  it("2. grille officielle de la SGI, prioritaire sur le taux déduit", () => {
    expect(resolveFeeSchedule("EIC", src)).toMatchObject({ origin: "officiel", label: "la grille officielle de EIC", sourceUrl: "https://exemple.org/grille.pdf" });
  });

  it("2 bis. un plafond homologué cède la place au taux réellement payé", () => {
    expect(resolveFeeSchedule("NSIA Capital", src)).toMatchObject({ origin: "deduit", schedule: { buyPct: 0.85, sellPct: 0.9 } });
    const withoutTrades = { ...src, deduced: [] };
    expect(resolveFeeSchedule("NSIA Capital", withoutTrades)).toMatchObject({ origin: "officiel", label: "le plafond homologué de SGI NSIA CAPITAL" });
  });

  it("grille publiée retrouvée quel que soit le tarif utilisé pour le calcul", () => {
    expect(officialTariffFor("nsia capital", src)).toMatchObject({ actorId: "nsia", shortName: "SGI NSIA CAPITAL" });
    expect(officialTariffFor("FGI", src)).toBeNull();
    expect(officialTariffFor(" ", src)).toBeNull();
  });

  it("3. taux déduit des opérations (même taux à la vente s'il n'y en a pas)", () => {
    expect(resolveFeeSchedule("hudson", src)).toMatchObject({ origin: "deduit", schedule: { mode: "global", buyPct: 1.2, sellPct: 1.2 }, label: "le taux de vos 3 opérations chez HUDSON & CIE" });
  });

  it("rien sans SGI ou pour une SGI inconnue", () => {
    expect(resolveFeeSchedule("", src)).toBeNull();
    expect(resolveFeeSchedule("Autre SGI", src)).toBeNull();
  });
});
