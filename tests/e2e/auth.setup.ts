import { expect, test as setup } from "@playwright/test";
import { ADMIN, MEMBRE } from "./comptes";

for (const [fichier, compte] of [
  ["membre", MEMBRE],
  ["admin", ADMIN],
] as const) {
  setup(`connexion ${fichier}`, async ({ page }) => {
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(compte.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(compte.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/tableau-de-bord/);
    await page.context().storageState({ path: `tests/e2e/.auth/${fichier}.json` });
  });
}
