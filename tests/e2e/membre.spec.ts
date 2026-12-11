import { expect, test } from "@playwright/test";

test.describe("Membre", () => {
  test("le tableau de bord et le marché s'affichent, les données de démonstration sont signalées", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/marche");
    await expect(page.getByText(/démonstration/i).first()).toBeVisible();
  });

  test("le bilan de la séance s'affiche sur le tableau de bord, les notifications du soir se règlent dans le profil", async ({ page }) => {
    await page.goto("/tableau-de-bord#bilan");
    const bilan = page.locator("#bilan");
    await expect(bilan.getByRole("heading", { name: "Bilan de la séance" })).toBeVisible();
    await expect(bilan.getByText("Cours fictifs")).toBeVisible();
    await expect(bilan.getByText(/en hausse/)).toBeVisible();
    await expect(bilan.getByText("Votre portefeuille sur la séance")).toBeVisible();

    await page.goto("/profil");
    await expect(page.getByTestId("notif-bilan_du_soir")).toBeVisible();
    const toggle = page.getByTestId("push-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).not.toHaveAttribute("data-state", "chargement");
  });

  test("le fichier d'installation et le récepteur de notifications sont publics", async ({ request }) => {
    const manifest = await request.get("/manifest.webmanifest");
    expect(manifest.ok()).toBe(true);
    expect((await manifest.json()).start_url).toBe("/tableau-de-bord");
    const sw = await request.get("/sw.js");
    expect(sw.ok()).toBe(true);
    expect(await sw.text()).toContain("notificationclick");
  });

  test("ajouter puis supprimer une transaction dans son portefeuille", async ({ page }) => {
    const note = `Test E2E ${Date.now()}`;
    await page.goto("/portefeuille");
    await page.getByRole("button", { name: "Ajouter une transaction" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Société").selectOption({ index: 1 });
    await dialog.getByLabel("Quantité (actions)").fill("3");
    await dialog.getByLabel("Prix unitaire (FCFA)").fill("1000");
    await dialog.getByLabel("Notes").fill(note);
    await dialog.getByRole("button", { name: /Enregistrer l'achat/ }).click();
    await expect(dialog).toBeHidden();

    const ligne = page.getByRole("row").filter({ hasText: note });
    await expect(ligne).toBeVisible();
    await ligne.getByRole("button", { name: /Supprimer la transaction/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByRole("row").filter({ hasText: note })).toHaveCount(0);
  });

  test("l'espace d'administration est introuvable pour un membre", async ({ page }) => {
    // Le rendu étant diffusé en flux, le code HTTP peut rester 200 : on vérifie le contenu.
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await expect(page.getByText("Espace administrateur")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Utilisateurs" })).toHaveCount(0);
  });
});
