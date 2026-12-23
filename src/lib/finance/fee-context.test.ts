import { describe, expect, it } from "vitest";
import { resolveFeeSchedule, type FeeSources } from "./fee-context";

const detail = { mode: "detail" as const, buyPct: 1, sellPct: 1, minCommission: null, taxPct: 0 };
const src: FeeSources = {
  brokers: [
    { id: "fgi", name: "FINANCE GESTION ET INTERMÉDIATION (FGI)" },
    { id: "eic", name: "ECOBANK INVESTMENT CORPORATION (EIC)" },
    { id: "hudson", name: "HUDSON & CIE" },
  ],
  official: { eic: { schedule: detail, sourceLabel: "Grille EIC", sourceUrl: "https://exemple.org/grille.pdf" } },
  mine: [{ id: "t1", brokerName: "FINANCE GESTION ET INTERMÉDIATION (FGI)", marketActorId: "fgi", schedule: { ...detail, mode: "global" }, source: "fiche_importee", isDefault: true }],
  deduced: [
    { key: "hudson", brokerName: "Hudson", buyPct: 1.2, sellPct: null, count: 3 },
    { key: "eic", brokerName: "EIC", buyPct: 1.5, sellPct: 1.5, count: 1 },
  ],
};

describe("resolveFeeSchedule", () => {
  it("1. tarif de l'utilisateur, quel que soit l'écriture du nom", () => {
    expect(resolveFeeSchedule("FGI", src)).toMatchObject({ origin: "mine", label: "votre tarif FGI (lu sur votre fiche)", tariffId: "t1" });
    expect(resolveFeeSchedule("Finance Gestion et Intermediation", src)?.origin).toBe("mine");
  });

  it("2. grille officielle de la SGI, prioritaire sur le taux déduit", () => {
    expect(resolveFeeSchedule("EIC", src)).toMatchObject({ origin: "officiel", label: "grille officielle de EIC", sourceUrl: "https://exemple.org/grille.pdf" });
  });

  it("3. taux déduit des opérations (même taux à la vente s'il n'y en a pas)", () => {
    expect(resolveFeeSchedule("hudson", src)).toMatchObject({ origin: "deduit", schedule: { mode: "global", buyPct: 1.2, sellPct: 1.2 }, label: "déduit de vos 3 opérations chez HUDSON & CIE" });
  });

  it("rien sans SGI ou pour une SGI inconnue", () => {
    expect(resolveFeeSchedule("", src)).toBeNull();
    expect(resolveFeeSchedule("Autre SGI", src)).toBeNull();
  });
});
