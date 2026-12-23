import { describe, expect, it } from "vitest";
import { sliceSafe, wellFormed } from "./unicode";

const hasLoneSurrogate = (s: string) => /\p{Surrogate}/u.test(s);

describe("texte sûr pour la base", () => {
  it("ne coupe jamais une lettre stylisée ou un émoji en deux", () => {
    const title = "𝐋𝐚 𝐁𝐑𝐕𝐌 📘";
    for (let end = 0; end <= title.length; end++) {
      const cut = sliceSafe(title, end);
      expect(hasLoneSurrogate(cut)).toBe(false);
      expect(cut.length).toBeLessThanOrEqual(end);
      expect(title.startsWith(cut)).toBe(true);
    }
    expect(sliceSafe("𝐁𝐑𝐕𝐌", 3)).toBe("𝐁");
    expect(sliceSafe("BRVM", 3)).toBe("BRV");
  });

  it("retire les demi-caractères isolés et garde les paires complètes", () => {
    expect(wellFormed("a\ud835b")).toBe("ab");
    expect(wellFormed("a\udc01b")).toBe("ab");
    expect(wellFormed("𝐁𝐑𝐕𝐌 📈")).toBe("𝐁𝐑𝐕𝐌 📈");
  });
});
