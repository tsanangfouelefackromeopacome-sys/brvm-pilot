import { describe, expect, it } from "vitest";
import {
  actorReviewSchema,
  actorCoordinates,
  actorTypeShort,
  actorWebsite,
  groupByCountry,
  joinFr,
  mapLink,
  parseActorSort,
  phoneLinks,
  sortActors,
  sortActorTypes,
  websiteLabel,
  type ActorRating,
} from "./actors";

const SGI = "Sociétés de Gestion et d'Intermédiation (SGI)";
const SGO = "Sociétés de Gestion d'OPCVM";
const SICAV = "Sociétés d'Invest. à Capital Variable (SICAV)";
const SGP = "Sociétés de Gestion de Patrimoine (SGP)";
const TCC = "Teneur de Comptes Conservateurs (TCC)";

describe("catégories d'acteurs agréés", () => {
  it("présente les SGI, puis les SGO, puis les SICAV et les SGP", () => {
    expect(sortActorTypes(["Bourses", TCC, SGP, SICAV, SGO, "Apporteurs d'Affaires (AA)", SGI])).toEqual([
      SGI,
      SGO,
      SICAV,
      SGP,
      TCC,
      "Apporteurs d'Affaires (AA)",
      "Bourses",
    ]);
  });

  it("donne un nom court aux catégories principales", () => {
    expect(actorTypeShort(SGI)).toBe("SGI");
    expect(actorTypeShort(SGO)).toBe("SGO");
    expect(actorTypeShort(SICAV)).toBe("SICAV");
    expect(actorTypeShort("Bourses")).toBe("Bourses");
  });
});

describe("tris", () => {
  const items = [
    { id: "1", name: "Zeta Bourse", country: "Sénégal" },
    { id: "2", name: "alpha Capital", country: "Côte d'Ivoire" },
    { id: "3", name: "Bêta Finance", country: null },
    { id: "4", name: "Gamma SGI", country: "Bénin" },
  ];
  const ratings = new Map<string, ActorRating>([
    ["1", { reviews: 2, average: 4.5, stars: [0, 0, 0, 1, 1] }],
    ["3", { reviews: 10, average: 4.5, stars: [0, 0, 0, 5, 5] }],
    ["4", { reviews: 1, average: 2, stars: [0, 1, 0, 0, 0] }],
  ]);

  it("ordre alphabétique sans tenir compte des majuscules ni des accents", () => {
    expect(sortActors(items, "nom", ratings).map((a) => a.id)).toEqual(["2", "3", "4", "1"]);
  });

  it("par pays, les pays inconnus en dernier", () => {
    const sorted = sortActors(items, "pays", ratings);
    expect(sorted.map((a) => a.id)).toEqual(["4", "2", "1", "3"]);
    expect(groupByCountry(sorted).map((g) => g.country)).toEqual(["Bénin", "Côte d'Ivoire", "Sénégal", "Pays non précisé"]);
  });

  it("par note : meilleure moyenne, puis le plus d'avis, les acteurs sans avis à la fin", () => {
    expect(sortActors(items, "note", ratings).map((a) => a.id)).toEqual(["3", "1", "4", "2"]);
  });

  it("un tri inconnu revient à l'ordre alphabétique", () => {
    expect(parseActorSort("pays")).toBe("pays");
    expect(parseActorSort("note")).toBe("note");
    expect(parseActorSort("prix")).toBe("nom");
    expect(parseActorSort(undefined)).toBe("nom");
  });
});

describe("coordonnées", () => {
  it("transforme les numéros complets en liens d'appel", () => {
    expect(phoneLinks("+225 27 20 31 11 00 / 27 20 31 11 01")).toEqual([
      { label: "+225 27 20 31 11 00", href: "tel:+2252720311100" },
      { label: "27 20 31 11 01", href: null },
    ]);
    expect(phoneLinks(" 226 70 20 90 22")).toEqual([{ label: "226 70 20 90 22", href: "tel:+22670209022" }]);
    expect(phoneLinks("00221 33 849 65 00")).toEqual([{ label: "00221 33 849 65 00", href: "tel:+221338496500" }]);
    expect(phoneLinks(null)).toEqual([]);
  });

  it("prépare le lien de carte et l'affichage du site", () => {
    expect(mapLink(["SGI Test", "Plateau, Abidjan", null])).toBe(
      "https://www.google.com/maps/search/?api=1&query=SGI%20Test%2C%20Plateau%2C%20Abidjan",
    );
    expect(mapLink([null, ""])).toBeNull();
    expect(websiteLabel("https://www.sgbci.ci/Sogebourse")).toBe("sgbci.ci/Sogebourse");
    expect(websiteLabel("https://versusbank.ci")).toBe("versusbank.ci");
  });

  it("affiche d'abord le site vérifié ou corrigé par l'équipe, puis celui de l'AMF-UMOA s'il n'est pas masqué", () => {
    const verified = { website_verified: "https://nsiacapital.com", website_verified_on: "2026-12-15" };
    expect(actorWebsite({ website: "https://www.biao.ci", ...verified })).toEqual({
      url: "https://nsiacapital.com",
      verifiedOn: "2026-12-15",
      replacesOfficial: true,
    });
    expect(actorWebsite({ website: null, ...verified })).toEqual({ url: "https://nsiacapital.com", verifiedOn: "2026-12-15", replacesOfficial: false });
    expect(actorWebsite({ website: "https://amf-exemple.ci", website_verified: null })).toEqual({
      url: "https://amf-exemple.ci",
      verifiedOn: null,
      replacesOfficial: false,
    });
    expect(actorWebsite({ website: "https://amf-exemple.ci", website_hidden: true })).toBeNull();
    expect(actorWebsite({ website: null, website_verified: null, website_verified_on: null })).toBeNull();
  });

  it("applique les corrections de l'équipe aux coordonnées et les liste", () => {
    const official = { website: "https://www.biao.ci", email: "info@biao.ci", phone: "20 31 21 21", head_office: "Plateau, Abidjan" };
    expect(actorCoordinates(official)).toMatchObject({ email: "info@biao.ci", phone: "20 31 21 21", headOffice: "Plateau, Abidjan", corrected: [] });
    const fixed = actorCoordinates({
      ...official,
      website_verified: "https://nsiacapital.com",
      website_verified_on: "2026-12-15",
      email_override: "contact@nsiacapital.com",
      head_office_override: "Immeuble NSIA, Plateau, Abidjan",
    });
    expect(fixed).toMatchObject({ email: "contact@nsiacapital.com", phone: "20 31 21 21", headOffice: "Immeuble NSIA, Plateau, Abidjan" });
    expect(fixed.corrected).toEqual(["le site internet", "l'e-mail", "l'adresse"]);
    expect(joinFr(fixed.corrected)).toBe("le site internet, l'e-mail et l'adresse");
    expect(joinFr(["le téléphone"])).toBe("le téléphone");
    expect(actorCoordinates({ ...official, website_hidden: true })).toMatchObject({ site: null, siteHidden: true });
  });
});

describe("avis des membres", () => {
  const actorId = "7b0c4a5e-2a3b-4c5d-8e9f-0a1b2c3d4e5f";

  it("accepte une note seule ou une note avec un commentaire", () => {
    expect(actorReviewSchema.parse({ actorId, rating: 5, comment: "" })).toEqual({ actorId, rating: 5, comment: "" });
    expect(actorReviewSchema.parse({ actorId, rating: 3, comment: "  Accueil correct.  " }).comment).toBe("Accueil correct.");
  });

  it("refuse une note hors de 1 à 5, un commentaire trop court ou contenant un lien", () => {
    expect(actorReviewSchema.safeParse({ actorId, rating: 0, comment: "" }).success).toBe(false);
    expect(actorReviewSchema.safeParse({ actorId, rating: 6, comment: "" }).success).toBe(false);
    expect(actorReviewSchema.safeParse({ actorId, rating: 4.5, comment: "" }).success).toBe(false);
    expect(actorReviewSchema.safeParse({ actorId, rating: 4, comment: "ok" }).success).toBe(false);
    expect(actorReviewSchema.safeParse({ actorId, rating: 4, comment: "Voir www.exemple.com" }).success).toBe(false);
    expect(actorReviewSchema.safeParse({ actorId: "x", rating: 4, comment: "" }).success).toBe(false);
  });
});
