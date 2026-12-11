import { expect, test } from "@playwright/test";

test.describe("Visiteur", () => {
  test("la page d'accueil présente la promesse et l'avertissement réglementaire", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Investissez avec");
    await expect(page.getByText("Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.").first()).toBeVisible();
    await expect(page.getByText(/ni une SGI/).first()).toBeVisible();
  });

  test("les tarifs affichent les offres indicatives en FCFA", async ({ page }) => {
    await page.goto("/tarifs");
    await expect(page.getByText(/2\s?500/).first()).toBeVisible();
    await expect(page.getByText(/5\s?000/).first()).toBeVisible();
  });

  test("les en-têtes de sécurité sont présents", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("les pages privées redirigent vers la connexion", async ({ page }) => {
    await page.goto("/portefeuille");
    await expect(page).toHaveURL(/\/connexion\?suivant=%2Fportefeuille/);
  });

  test("un mauvais mot de passe est refusé sans révéler si le compte existe", async ({ page }) => {
    await page.goto("/connexion");
    // Adresse inexistante : la réponse doit être identique à celle d'un mauvais mot de passe.
    await page.getByLabel("Adresse e-mail").fill(`inconnu-${Date.now()}@exemple.test`);
    await page.getByLabel("Mot de passe", { exact: true }).fill("MauvaisMotDePasse1");
    await page.getByRole("button", { name: "Se connecter" }).click();
    // Message générique, ou limitation anti-force brute si le test est relancé plusieurs fois.
    await expect(page.getByText(/Adresse e-mail ou mot de passe incorrect\.|Trop de tentatives/).first()).toBeVisible();
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("les pages légales et de contact sont accessibles", async ({ page }) => {
    for (const [path, titre] of [
      ["/mentions-legales", /Mentions légales/],
      ["/confidentialite", /confidentialité/i],
      ["/conditions", /Conditions/],
      ["/contact", /Contact/],
    ] as const) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(titre);
    }
  });

  test("le formulaire de contact valide les champs avant tout envoi", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: /Envoyer/ }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
  });
});
