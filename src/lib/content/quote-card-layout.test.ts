import { describe, expect, it } from "vitest";
import { cardFileName, cardFontSize, cardTypography, cardWords } from "./quote-card-layout";

describe("image d'une citation", () => {
  it("réduit la taille du texte quand la citation s'allonge", () => {
    expect(cardFontSize("Épargner, c'est se payer soi-même en premier.")).toBe(88);
    expect(cardFontSize("x".repeat(150))).toBe(62);
    expect(cardFontSize("x".repeat(600))).toBe(35);
    const sizes = [10, 100, 200, 300, 400, 500, 600].map((n) => cardFontSize("x".repeat(n)));
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });

  it("donne un nom de fichier sans accents ni caractères spéciaux", () => {
    expect(cardFileName("Épargner, c'est se payer soi-même en premier.")).toBe("citation-epargner-c-est-se-payer-soi.png");
    expect(cardFileName("« … »")).toBe("citation-brvm-pilot.png");
  });

  it("soigne la typographie : apostrophes courbes, espaces insécables avant la ponctuation haute", () => {
    expect(cardTypography("Investir, c'est apprendre : vraiment ?")).toBe("Investir, c’est apprendre\u00a0: vraiment\u00a0?");
  });

  it("met en couleur les expressions importantes, chacune avec sa couleur", () => {
    const words = cardWords("Épargner, c'est faire une promesse à votre futur vous ; investir, c'est la tenir.", ["investir, c'est la tenir", "une promesse"]);
    const colored = words.filter((w) => w.accent !== null).map((w) => `${w.accent}:${w.text}`);
    expect(colored).toEqual(["1:une", "1:promesse", "0:investir,", "0:c’est", "0:la", "0:tenir."]);
    expect(words.find((w) => w.text.startsWith("vous"))?.text).toBe("vous\u00a0;");
    expect(cardWords("Sans couleur.", []).every((w) => w.accent === null)).toBe(true);
    // Expression absente du texte : ignorée
    expect(cardWords("Le temps.", ["patience"]).every((w) => w.accent === null)).toBe(true);
  });
});
