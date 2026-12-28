import { describe, expect, it } from "vitest";
import { buildUserContext, conversationTitle, parsePostSuggestion } from "./prompts";

const base = { firstName: "Awa", country: "Sénégal", investorLevel: "debutant", today: "2026-12-11" };

describe("buildUserContext", () => {
  it("transmet les leçons de l'Académie avec leur lien et le rappel des exemples fictifs", () => {
    const ctx = buildUserContext({
      ...base,
      portfolio: null,
      lessons: [
        { course: "Comprendre la BRVM", title: "Une séance heure par heure", path: "/academie/comprendre-la-brvm/seance", excerpt: "Le fixing de clôture a lieu à 14 h 30." },
      ],
    });
    expect(ctx).toContain("Leçons de l'Académie BRVM PILOT");
    expect(ctx).toContain("« Une séance heure par heure » (/academie/comprendre-la-brvm/seance)");
    expect(ctx).toContain("fixing de clôture");
    expect(ctx).toContain("fictifs");
  });

  it("transmet les chiffres officiels des sociétés citées, datés et sans consigne d'achat", () => {
    const ctx = buildUserContext({
      ...base,
      portfolio: null,
      quotes: [
        { symbol: "SNTS", name: "Sonatel", sector: "Télécommunications", date: "2026-12-11", close: 25000, changePct: 1.2, ytdChangePct: null, per: 9.5, netYield: 6.4, suspended: false, isDemo: false },
      ],
    });
    expect(ctx).toContain("Bulletin Officiel de la Cote");
    expect(ctx).toContain("SNTS (Sonatel, secteur Télécommunications), séance du 2026-12-11");
    expect(ctx).toContain("cours 25 000 FCFA");
    expect(ctx).toContain("depuis le 1er janvier non publié");
    expect(ctx).toContain("aucune recommandation d'achat ou de vente");
  });

  it("ajoute le plus haut, le plus bas et la variation sur un an quand l'historique existe", () => {
    const quote = { symbol: "SNTS", name: "Sonatel", sector: "Télécommunications", date: "2026-12-24", close: 2750, changePct: 0.5, ytdChangePct: 12.1, per: 9.5, netYield: 6.4, suspended: false, isDemo: false };
    const full = buildUserContext({
      ...base,
      portfolio: null,
      quotes: [{ ...quote, year: { from: "2025-12-24", full: true, changePct: 10, high: 2900, highDate: "2026-06-10", low: 2300, lowDate: "2026-02-03" } }],
    });
    expect(full).toContain("Sur 1 an : plus haut 2 900 FCFA le 2026-06-10, plus bas 2 300 FCFA le 2026-02-03, variation 10 % depuis le 2025-12-24 (hors dividendes)");
    const short = buildUserContext({
      ...base,
      portfolio: null,
      quotes: [{ ...quote, year: { from: "2026-11-26", full: false, changePct: null, high: 2800, highDate: "2026-12-01", low: 2600, lowDate: "2026-11-27" } }],
    });
    expect(short).toContain("Depuis le 2026-11-26 (historique plus court qu'un an) : plus haut 2 800 FCFA");
    expect(short).not.toContain("variation 10");
  });

  it("n'ajoute aucune ligne Académie sans leçon trouvée", () => {
    expect(buildUserContext({ ...base, portfolio: null, lessons: [] })).not.toContain("Leçons de l'Académie");
  });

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
