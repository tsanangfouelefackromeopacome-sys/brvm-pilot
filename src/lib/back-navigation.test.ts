import { describe, expect, it } from "vitest";
import { parentPath } from "./back-navigation";

describe("parentPath", () => {
  it("remonte d'un niveau", () => {
    expect(parentPath("/marche/SNTS", "/tableau-de-bord")).toBe("/marche");
    expect(parentPath("/admin/paiements", "/tableau-de-bord")).toBe("/admin");
    expect(parentPath("/academie/debuter/lecon-1", "/tableau-de-bord")).toBe("/academie/debuter");
  });
  it("revient à l'accueil depuis une rubrique principale", () => {
    expect(parentPath("/marche", "/tableau-de-bord")).toBe("/tableau-de-bord");
    expect(parentPath("/tarifs", "/")).toBe("/");
  });
  it("saute les chemins intermédiaires sans page", () => {
    expect(parentPath("/academie/debuter/quiz/123", "/tableau-de-bord")).toBe("/academie/debuter");
    expect(parentPath("/inspiration/citations/abc", "/tableau-de-bord")).toBe("/inspiration");
    expect(parentPath("/lexique/dividende", "/")).toBe("/lexique");
    expect(parentPath("/partage/citation/abc", "/")).toBe("/");
  });
});
