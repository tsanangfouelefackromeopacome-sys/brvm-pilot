import { describe, expect, it } from "vitest";
import { lessonExcerpt, lessonScore, questionKeywords } from "./lesson-search";

describe("questionKeywords", () => {
  it("retire accents, ponctuation et mots vides", () => {
    expect(questionKeywords("Comment fonctionne le règlement-livraison à la BRVM ?")).toEqual(["fonctionne", "reglement-livraison"]);
  });

  it("garde 8 mots au plus, sans doublon", () => {
    const words = questionKeywords("dividende dividende rendement coupon fixing clôture séance ordre limite marché carnet");
    expect(words).toHaveLength(8);
    expect(new Set(words).size).toBe(8);
  });

  it("renvoie une liste vide pour une question sans mot utile", () => {
    expect(questionKeywords("Bonjour, merci !")).toEqual([]);
  });
});

describe("lessonScore", () => {
  it("donne plus de poids au titre et reconnaît le pluriel", () => {
    const words = ["dividendes"];
    const inTitle = lessonScore("Le dividende", "Texte sans rapport.", words);
    const inText = lessonScore("Autre sujet", "Le dividende est versé une fois par an.", words);
    expect(inTitle).toBe(3);
    expect(inText).toBe(1);
  });

  it("plafonne les répétitions d'un même mot", () => {
    expect(lessonScore("x", "frais ".repeat(40), ["frais"])).toBe(5);
  });
});

describe("lessonExcerpt", () => {
  const content = [
    "## Les horaires",
    "La séance commence par une pré-ouverture.",
    "> **À retenir**\n> Le **fixing** de clôture a lieu à 14 h 30 (heure GMT).",
    "| Phase | Heure |\n|---|---|\n| Fixing | 14 h 30 |",
    "Un paragraphe sans rapport avec la question.",
  ].join("\n\n");

  it("choisit les passages utiles, sans balises Markdown, dans l'ordre du texte", () => {
    const excerpt = lessonExcerpt(content, ["fixing", "cloture"]);
    expect(excerpt).toContain("Le fixing de clôture a lieu à 14 h 30");
    expect(excerpt).toContain("Phase | Heure");
    expect(excerpt).not.toContain("**");
    expect(excerpt).not.toContain("> ");
    expect(excerpt).not.toContain("sans rapport");
    expect(excerpt.indexOf("À retenir")).toBeLessThan(excerpt.indexOf("Phase"));
  });

  it("respecte la longueur maximale", () => {
    expect(lessonExcerpt("mot ".repeat(2000), ["mot"], 300).length).toBeLessThanOrEqual(300);
  });
});
