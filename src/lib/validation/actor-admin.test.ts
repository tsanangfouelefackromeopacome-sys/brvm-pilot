import { describe, expect, it } from "vitest";
import { actorCorrectionSchema } from "./actor-admin";

const empty = { website: "", websiteHidden: false, email: "", phone: "", headOffice: "" };

describe("corrections d'un acteur par l'administrateur", () => {
  it("champs vides : la valeur officielle reste affichée", () => {
    expect(actorCorrectionSchema.parse(empty)).toEqual({ website: null, websiteHidden: false, email: null, phone: null, headOffice: null });
  });

  it("normalise un site saisi sans https et refuse un site non sécurisé ou invalide", () => {
    expect(actorCorrectionSchema.parse({ ...empty, website: "nsiacapital.com/" }).website).toBe("https://nsiacapital.com");
    expect(actorCorrectionSchema.parse({ ...empty, website: "https://phoenixafricaholding.com/pcm/" }).website).toBe("https://phoenixafricaholding.com/pcm");
    expect(actorCorrectionSchema.safeParse({ ...empty, website: "http://www.exemple.ci" }).success).toBe(false);
    expect(actorCorrectionSchema.safeParse({ ...empty, website: "www.sgbci" }).success).toBe(false);
    expect(actorCorrectionSchema.safeParse({ ...empty, website: "a.com b.com" }).success).toBe(false);
  });

  it("n'accepte qu'un e-mail de la société", () => {
    expect(actorCorrectionSchema.parse({ ...empty, email: "Contact@NsiaCapital.com" }).email).toBe("contact@nsiacapital.com");
    expect(actorCorrectionSchema.safeParse({ ...empty, email: "sgi.exemple@gmail.com" }).success).toBe(false);
    expect(actorCorrectionSchema.safeParse({ ...empty, email: "jean.dupont@sgi.ci" }).success).toBe(false);
    expect(actorCorrectionSchema.safeParse({ ...empty, email: "a@sgi.ci; b@sgi.ci" }).success).toBe(false);
  });

  it("vérifie le téléphone et l'adresse", () => {
    expect(actorCorrectionSchema.parse({ ...empty, phone: " +225  27 20 31 21 21 " }).phone).toBe("+225 27 20 31 21 21");
    expect(actorCorrectionSchema.safeParse({ ...empty, phone: "appeler le 12" }).success).toBe(false);
    expect(actorCorrectionSchema.parse({ ...empty, headOffice: "Plateau,  Abidjan" }).headOffice).toBe("Plateau, Abidjan");
    expect(actorCorrectionSchema.safeParse({ ...empty, headOffice: "<b>x</b>" }).success).toBe(false);
  });

  it("masquer le site officiel n'a d'effet que sans site corrigé", () => {
    expect(actorCorrectionSchema.parse({ ...empty, websiteHidden: true }).websiteHidden).toBe(true);
    expect(actorCorrectionSchema.parse({ ...empty, website: "nsiacapital.com", websiteHidden: true }).websiteHidden).toBe(false);
  });
});
