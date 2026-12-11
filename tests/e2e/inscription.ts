import { expect, type Page } from "@playwright/test";

/** Crée un compte de test par le formulaire public (confirmation par e-mail désactivée). */
export async function inscrire(page: Page, email: string, password: string) {
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Test Inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  await page.getByRole("checkbox", { name: /J.accepte les/ }).click();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
}

export async function seConnecter(page: Page, email: string, password: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

export { expect };
