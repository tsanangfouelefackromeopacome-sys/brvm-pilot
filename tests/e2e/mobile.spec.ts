import { expect, test } from "./fixtures";

test.describe("Mobile", () => {
  test("aucune page principale ne défile horizontalement", async ({ page }) => {
    for (const path of ["/", "/tarifs", "/ebook", "/tableau-de-bord", "/marche", "/marche/SNTS", "/marche/opcvm", "/marche/bilans", "/ma-selection", "/portefeuille", "/dividendes", "/outils", "/outils/profil-investisseur", "/outils/interets-composes", "/outils/vivre-de-ses-dividendes", "/outils/plus-ou-moins-value", "/outils/obligations", "/outils/fourchette-de-cours", "/outils/largeur-du-marche", "/outils/carte-du-marche", "/outils/classement", "/outils/comparer-des-actions?titres=SNTS,SGBC", "/outils/si-j-avais-investi?titre=SNTS&date=2025-03-03&montant=1000000", "/inspiration", "/academie", "/videotheque", "/assistant", "/actualites", "/actualites/societes", "/actualites/agrees", "/profil"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
});
