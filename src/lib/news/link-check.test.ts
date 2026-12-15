import { describe, expect, it } from "vitest";
import { classifyFetchError, classifyHttpStatus } from "./link-check";

describe("contrôle des liens des sites", () => {
  it("classe les réponses HTTP", () => {
    expect(classifyHttpStatus(200)).toEqual({ status: "ok", note: null });
    expect(classifyHttpStatus(403)).toMatchObject({ status: "ok", note: expect.stringContaining("limite les vérifications automatiques") });
    expect(classifyHttpStatus(404)).toEqual({ status: "erreur", note: "Page introuvable (code 404)." });
    expect(classifyHttpStatus(500)).toEqual({ status: "erreur", note: "Le site renvoie une erreur (code 500)." });
    expect(classifyHttpStatus(400)).toEqual({ status: "erreur", note: "Le site refuse la page (code 400)." });
  });

  it("traduit les erreurs réseau en raison lisible", () => {
    const withCause = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code } });
    expect(classifyFetchError(Object.assign(new Error("délai"), { name: "TimeoutError" })).note).toBe("Le site ne répond pas (délai de 10 s dépassé).");
    expect(classifyFetchError(withCause("ENOTFOUND")).note).toBe("Adresse introuvable (nom de domaine inconnu).");
    expect(classifyFetchError(withCause("UNABLE_TO_VERIFY_LEAF_SIGNATURE")).note).toBe("Certificat de sécurité refusé.");
    expect(classifyFetchError(withCause("CERT_HAS_EXPIRED")).note).toBe("Certificat de sécurité refusé.");
    expect(classifyFetchError(withCause("ECONNREFUSED")).note).toBe("Connexion refusée par le serveur du site.");
    expect(classifyFetchError(withCause("UND_ERR_CONNECT_TIMEOUT")).status).toBe("erreur");
    expect(classifyFetchError(new Error("autre"))).toEqual({ status: "erreur", note: "Le site est injoignable." });
  });
});
