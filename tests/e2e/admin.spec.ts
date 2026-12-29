import { problemesAccessibilite } from "./accessibilite";
import { expect, test, waitForStreamedContent } from "./fixtures";
import { MEMBRE } from "./comptes";
import { inscrire, seConnecter } from "./inscription";

test.describe("Administrateur", () => {
  test("les pages d'administration respectent les règles d'accessibilité WCAG AA (thèmes sombre et clair)", async ({ page }) => {
    test.setTimeout(180_000);
    const pages = [
      "/admin", "/admin/utilisateurs", "/admin/paiements", "/admin/messages", "/admin/avis", "/admin/acteurs", "/admin/actualites", "/admin/bilans", "/admin/comptes",
      "/admin/sources", "/admin/inspiration", "/admin/inspiration/citations", "/admin/inspiration/lexique", "/admin/inspiration/videos",
      "/admin/academie", "/admin/ebook", "/admin/videotheque", "/admin/notifications", "/admin/journal",
    ];
    expect(await problemesAccessibilite(page, pages)).toEqual([]);
  });

  test("la vue d'ensemble et la liste des comptes s'affichent", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Espace administrateur" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "À traiter" })).toBeVisible();

    await page.goto("/admin/utilisateurs");
    await page.getByPlaceholder("Nom ou e-mail").fill(MEMBRE.email);
    await page.getByRole("button", { name: "Rechercher" }).click();
    // Formulaire GET classique : rechargement complet de la page, donc même attente qu'après un goto.
    await page.waitForURL(/[?&]q=/);
    await waitForStreamedContent(page);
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

  test("une vidéo ajoutée est proposée sous la citation du jour puis supprimée", async ({ page }) => {
    const titre = `Vidéo E2E ${Date.now()}`;
    await page.goto("/admin/inspiration/videos");
    await page.getByRole("button", { name: "Ajouter une vidéo" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Lien de la vidéo").fill("https://exemple.com/video");
    await dialog.getByLabel("Titre affiché").fill(titre);
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog.getByText(/TikTok, YouTube, Facebook ou Instagram uniquement/)).toBeVisible();

    await dialog.getByLabel("Lien de la vidéo").fill(`https://www.tiktok.com/@podcastopulence/video/${Date.now()}`);
    await expect(dialog.getByText("Plateforme reconnue : TikTok.")).toBeVisible();
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(titre)).toBeVisible();

    try {
      await page.goto("/inspiration");
      const lien = page.getByRole("link", { name: new RegExp(`Voir la vidéo sur TikTok.*${titre}`) });
      await expect(lien).toBeVisible();
      const href = await lien.getAttribute("href");
      expect(href).toMatch(/^\/videos\/[0-9a-f-]{36}$/);
      const res = await page.request.get(href!, { maxRedirects: 0 });
      expect(res.status()).toBe(303);
      expect(res.headers()["location"]).toMatch(/^https:\/\/www\.tiktok\.com\/@podcastopulence\/video\//);
    } finally {
      await page.goto("/admin/inspiration/videos");
      const ligne = page.getByRole("listitem").filter({ hasText: titre });
      await ligne.getByRole("button", { name: "Supprimer" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirmer" }).click();
      await expect(page.getByText(titre)).toHaveCount(0);
    }
  });

  test("acteurs agréés : contrôle des liens et formulaire de correction", async ({ page }) => {
    await page.goto("/admin/acteurs");
    await expect(page.getByRole("button", { name: /Vérifier les liens maintenant/ })).toBeVisible();
    await expect(page.getByText(/acteurs actifs/)).toBeVisible();
    // La liste vient de l'AMF-UMOA : elle peut être vide sur une base de test neuve
    const modifier = page.getByRole("button", { name: /Modifier les coordonnées de/ });
    if (await modifier.count()) {
      await modifier.first().click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel(/Site internet/).fill("http://site-non-securise.ci");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog.getByText("Seuls les sites sécurisés (https://) sont acceptés.")).toBeVisible();
      await dialog.getByRole("button", { name: "Annuler" }).click();
      await expect(dialog).toBeHidden();
    }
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

test.describe("Mot de passe oublié (sans e-mail)", () => {
  test("un mot de passe temporaire permet à un membre de se reconnecter", async ({ page, browser }, testInfo) => {
    const email = `oubli-${Date.now()}@exemple.test`;
    const baseURL = testInfo.project.use.baseURL;
    const visiteur = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    try {
      const membre = await visiteur.newPage();
      await inscrire(membre, email, "Ancien2026pass");
      await expect(membre).toHaveURL(/\/bienvenue/);
      await visiteur.clearCookies();

      await page.goto(`/admin/utilisateurs?q=${encodeURIComponent(email)}`);
      const ligne = page.getByRole("listitem").filter({ hasText: email });
      await ligne.getByRole("button", { name: "Mot de passe temporaire" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Générer" }).click();
      const code = page.getByTestId("mot-de-passe-temporaire");
      await expect(code).toHaveText(/^[A-Za-z2-9]{12}$/);
      const temporaire = (await code.textContent())!.trim();
      await page.getByRole("dialog").getByRole("button", { name: "Terminé" }).click();
      await expect(code).toHaveCount(0);

      // L'ancien mot de passe ne fonctionne plus, le temporaire oui.
      await seConnecter(membre, email, "Ancien2026pass");
      await expect(membre.getByText(/Adresse e-mail ou mot de passe incorrect\./)).toBeVisible();
      await seConnecter(membre, email, temporaire);
      await expect(membre).toHaveURL(/\/(bienvenue|tableau-de-bord)/);

      // Journalisé sans le mot de passe
      await page.goto("/admin/journal");
      await expect(page.getByText("Mot de passe temporaire attribué").first()).toBeVisible();
      await expect(page.getByText(temporaire)).toHaveCount(0);
    } finally {
      await visiteur.close();
    }
  });

  test("pas de mot de passe temporaire pour son propre compte", async ({ page }) => {
    await page.goto("/admin/utilisateurs?q=admin%40brvmpilot.local");
    const ligne = page.getByRole("listitem").filter({ hasText: "admin@brvmpilot.local" });
    await expect(ligne).toBeVisible();
    await expect(ligne.getByRole("button", { name: "Mot de passe temporaire" })).toHaveCount(0);
  });
});
