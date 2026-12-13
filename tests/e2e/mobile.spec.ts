import { expect, test } from "@playwright/test";

test.describe("Mobile", () => {
  test("aucune page principale ne défile horizontalement", async ({ page }) => {
    for (const path of ["/", "/tarifs", "/ebook", "/tableau-de-bord", "/marche", "/marche/SNTS", "/portefeuille", "/dividendes", "/inspiration", "/academie", "/assistant", "/actualites", "/actualites/societes", "/actualites/agrees", "/profil"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
});
