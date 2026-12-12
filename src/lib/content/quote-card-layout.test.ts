import { describe, expect, it } from "vitest";
import { cardFileName, cardFontSize } from "./quote-card-layout";

describe("image d'une citation", () => {
  it("réduit la taille du texte quand la citation s'allonge", () => {
    expect(cardFontSize("Épargner, c'est se payer soi-même en premier.")).toBe(68);
    expect(cardFontSize("x".repeat(150))).toBe(52);
    expect(cardFontSize("x".repeat(600))).toBe(31);
    const sizes = [10, 100, 200, 300, 400, 500, 600].map((n) => cardFontSize("x".repeat(n)));
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });

  it("donne un nom de fichier sans accents ni caractères spéciaux", () => {
    expect(cardFileName("Épargner, c'est se payer soi-même en premier.")).toBe("citation-epargner-c-est-se-payer-soi.png");
    expect(cardFileName("« … »")).toBe("citation-brvm-pilot.png");
  });
});
