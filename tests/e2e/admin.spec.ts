import { expect, test } from "@playwright/test";
import { MEMBRE } from "./comptes";

test.describe("Administrateur", () => {
  test("la vue d'ensemble et la liste des comptes s'affichent", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Espace administrateur" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "À traiter" })).toBeVisible();

    await page.goto("/admin/utilisateurs");
    await page.getByPlaceholder("Nom ou e-mail").fill(MEMBRE.email);
    await page.getByRole("button", { name: "Rechercher" }).click();
    await expect(page.getByText(MEMBRE.email)).toBeVisible();
  });

  test("une diffusion vers un lien externe est refusée", async ({ page }) => {
    await page.goto("/admin/notifications");
    await page.getByLabel("Titre").fill("Essai");
    await page.getByLabel("Lien dans l'application").fill("https://exemple.com");
    await page.getByLabel(/Je confirme l'envoi/).check();
    await page.getByRole("button", { name: "Envoyer la notification" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
  });

  test("le journal d'audit est consultable", async ({ page }) => {
    await page.goto("/admin/journal");
    await expect(page.getByText(/Journal en ajout seul/)).toBeVisible();
  });
});

test.describe("Suspension de compte", () => {
  async function basculer(page: import("@playwright/test").Page, action: "Suspendre" | "Réactiver") {
    await page.goto(`/admin/utilisateurs?q=${encodeURIComponent(MEMBRE.email)}`);
    const ligne = page.locator("li, tr, div").filter({ hasText: MEMBRE.email }).filter({ has: page.getByRole("button", { name: action }) }).last();
    await ligne.getByRole("button", { name: action }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByText(action === "Suspendre" ? /Compte suspendu/ : /Compte réactivé/).first()).toBeVisible();
  }

  async function connexionMembre(browser: import("@playwright/test").Browser) {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto("/connexion");
    await page.getByLabel("Adresse e-mail").fill(MEMBRE.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(MEMBRE.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    return { context, page };
  }

  test("un compte suspendu ne peut plus se connecter, puis le peut après réactivation", async ({ page, browser }) => {
    await basculer(page, "Suspendre");
    try {
      const { context, page: membre } = await connexionMembre(browser);
      await expect(membre.getByText("Ce compte est suspendu.", { exact: false })).toBeVisible();
      await expect(membre).toHaveURL(/\/connexion/);
      await context.close();
    } finally {
      await basculer(page, "Réactiver");
    }
    const { context, page: membre } = await connexionMembre(browser);
    await expect(membre).toHaveURL(/\/tableau-de-bord/);
    await context.close();
  });
});
