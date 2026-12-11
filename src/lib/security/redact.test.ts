import { describe, expect, it } from "vitest";
import { redactErrorMessage } from "./redact";

describe("redactErrorMessage", () => {
  it("retire les paramètres d'URL et les identifiants intégrés", () => {
    expect(redactErrorMessage("GET https://api.exemple.com/v1/cotations?token=abc123&jour=1 a échoué")).toBe(
      "GET https://api.exemple.com/v1/cotations a échoué",
    );
    expect(redactErrorMessage("échec https://moi:motdepasse@flux.exemple.com/rss")).toBe("échec https://flux.exemple.com/rss");
  });

  it("masque les secrets explicites", () => {
    expect(redactErrorMessage("Unauthorized: api_key=XYZ987 refusée")).toBe("Unauthorized: api_key=[masqué] refusée");
    expect(redactErrorMessage('Authorization: "Bearer abc.def"')).toBe("Authorization: [masqué]");
    expect(redactErrorMessage("clé sk_exemple_ABCDEFGHIJKLMNOPQRST invalide")).toBe("clé [masqué] invalide");
  });

  it("limite la longueur et normalise les espaces", () => {
    const out = redactErrorMessage(`erreur\n\n${"x".repeat(500)}`, 50);
    expect(out).toHaveLength(50);
    expect(out.startsWith("erreur x")).toBe(true);
    expect(out.endsWith("…")).toBe(true);
  });

  it("laisse intact un message ordinaire", () => {
    expect(redactErrorMessage("Flux injoignable.")).toBe("Flux injoignable.");
  });
});
