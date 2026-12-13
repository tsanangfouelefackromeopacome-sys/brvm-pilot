import { describe, expect, it } from "vitest";
import { normalizeQuote, parseGeneratedQuote, themeOfDay } from "./daily-quote";

describe("citation du jour rédigée par l'IA", () => {
  const ok = JSON.stringify({ texte: "Le temps récompense l'investisseur qui sait rester fidèle à son plan.", expressions: ["fidèle à son plan", "absent"], theme: "patience" });

  it("accepte une citation conforme et ne garde que les expressions présentes dans le texte", () => {
    expect(parseGeneratedQuote(`Voici :\n${ok}`, [])).toEqual({
      text: "Le temps récompense l'investisseur qui sait rester fidèle à son plan.",
      highlights: ["fidèle à son plan"],
      category: "patience",
    });
  });

  it("refuse les chiffres, les textes trop courts, les doublons et les réponses illisibles", () => {
    expect(parseGeneratedQuote(JSON.stringify({ texte: "Investissez 10 000 FCFA chaque mois et vous serez riche demain.", expressions: [] }), [])).toBeNull();
    expect(parseGeneratedQuote(JSON.stringify({ texte: "Trop court.", expressions: [] }), [])).toBeNull();
    expect(parseGeneratedQuote(ok, ["Le temps récompense l’investisseur qui sait rester fidèle à son plan !"])).toBeNull();
    expect(parseGeneratedQuote("pas de JSON", [])).toBeNull();
  });

  it("varie le thème selon le jour et compare les textes sans accents ni ponctuation", () => {
    expect(new Set([0, 1, 2, 3, 4, 5].map(themeOfDay)).size).toBe(6);
    expect(normalizeQuote("Épargner, c’est choisir !")).toBe("epargner c est choisir");
  });
});
