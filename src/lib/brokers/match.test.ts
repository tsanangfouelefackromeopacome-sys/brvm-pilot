import { describe, expect, it } from "vitest";
import { brokerAcronym, brokerShortName, matchBroker } from "./match";

const SGI = [
  { id: "fgi", name: "FINANCE GESTION ET INTERMÉDIATION (FGI)" },
  { id: "eic", name: "ECOBANK INVESTMENT CORPORATION (EIC)" },
  { id: "benin", name: "SGI BÉNIN SA" },
  { id: "mali", name: "SGI MALI" },
  { id: "nsia", name: "SGI NSIA CAPITAL (EX SGI NSIA FINANCES)" },
  { id: "hudson", name: "HUDSON & CIE" },
  { id: "agi", name: "AFRICAINE DE GESTION ET D’INTERMEDIATION (AGI)" },
];

describe("matchBroker", () => {
  it("reconnaît le sigle, le nom complet et les variantes d'écriture", () => {
    expect(matchBroker("FGI", SGI)?.id).toBe("fgi");
    expect(matchBroker("fgi", SGI)?.id).toBe("fgi");
    expect(matchBroker("Finance Gestion et Intermediation", SGI)?.id).toBe("fgi");
    expect(matchBroker("FINANCE GESTION ET INTERMÉDIATION (FGI)", SGI)?.id).toBe("fgi");
    expect(matchBroker("Ecobank Investment Corporation", SGI)?.id).toBe("eic");
    expect(matchBroker("SGI Bénin", SGI)?.id).toBe("benin");
    expect(matchBroker("Hudson", SGI)?.id).toBe("hudson");
    expect(matchBroker("Africaine de gestion et d'intermédiation", SGI)?.id).toBe("agi");
  });

  it("ne devine pas quand c'est ambigu ou inconnu", () => {
    expect(matchBroker("SGI", SGI)).toBeNull();
    expect(matchBroker("Banque X", SGI)).toBeNull();
    expect(matchBroker("", SGI)).toBeNull();
    expect(matchBroker(null, SGI)).toBeNull();
  });
});

describe("noms courts", () => {
  it("sigle quand il existe", () => {
    expect(brokerAcronym("FINANCE GESTION ET INTERMÉDIATION (FGI)")).toBe("fgi");
    expect(brokerShortName("FINANCE GESTION ET INTERMÉDIATION (FGI)")).toBe("FGI");
    expect(brokerShortName("SGI NSIA CAPITAL (EX SGI NSIA FINANCES)")).toBe("SGI NSIA CAPITAL");
    expect(brokerShortName("HUDSON & CIE")).toBe("HUDSON & CIE");
  });
});
