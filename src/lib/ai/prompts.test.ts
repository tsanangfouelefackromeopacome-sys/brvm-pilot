import { describe, expect, it } from "vitest";
import { buildUserContext, conversationTitle, parsePostSuggestion } from "./prompts";

const base = { firstName: "Awa", country: "Sénégal", investorLevel: "debutant", today: "2026-12-11" };

describe("buildUserContext", () => {
  it("n'expose pas le portefeuille sans autorisation", () => {
    const ctx = buildUserContext({ ...base, portfolio: null });
    expect(ctx).toContain("n'a pas autorisé");
    expect(ctx).not.toContain("FCFA");
  });

  it("signale les cours de démonstration et résume les positions autorisées", () => {
    const ctx = buildUserContext({
      ...base,
      portfolio: {
        positions: [{ symbol: "SNTS", name: "Sonatel", quantity: 10, averageCost: 15000, lastPrice: 16000, unrealizedPnlPct: 6.67 }],
        investedAmount: 150000,
        marketValue: 160000,
        realizedPnl: 0,
        hasDemoPrices: true,
      },
    });
    expect(ctx).toContain("DÉMONSTRATION");
    expect(ctx).toContain("SNTS (Sonatel) : 10 titre(s)");
    expect(ctx).toContain("+6,7 %");
    expect(ctx).toContain("débutant");
  });
});

describe("conversationTitle", () => {
  it("tronque proprement les longs messages", () => {
    expect(conversationTitle("  Qu'est-ce   qu'un dividende ? ")).toBe("Qu'est-ce qu'un dividende ?");
    expect(conversationTitle("a".repeat(100))).toHaveLength(58);
  });
});

describe("parsePostSuggestion", () => {
  it("sépare le titre du texte", () => {
    expect(parsePostSuggestion("## « La patience paie »\n\nInvestir sur le long terme demande de la constance.")).toEqual({
      title: "La patience paie",
      body: "Investir sur le long terme demande de la constance.",
    });
  });
  it("rejette une réponse inexploitable", () => {
    expect(parsePostSuggestion("Titre seul")).toBeNull();
  });
});
