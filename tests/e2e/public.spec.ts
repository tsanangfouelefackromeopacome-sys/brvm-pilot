import { expect, test } from "./fixtures";
import { problemesAccessibilite } from "./accessibilite";
import { inscrire } from "./inscription";

test.describe("Visiteur", () => {
  test("la page d'accueil présente la promesse et l'avertissement réglementaire", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Investissez avec");
    await expect(page.getByText("Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.").first()).toBeVisible();
    await expect(page.getByText(/ni une SGI/).first()).toBeVisible();
  });

  test("le bouton « Installer l'application » installe directement quand le navigateur le permet, le guide restant une alternative", async ({ page }) => {
    const bouton = page.getByRole("button", { name: "Installer l'application sur votre téléphone ou ordinateur" });

    // Navigateur récent (Chrome, Edge 158+) : installation en un clic, aucune fenêtre d'explication.
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "install", {
        configurable: true,
        value: async () => {
          document.body.dataset.installation = "lancée";
          return {};
        },
      });
    });
    await page.goto("/");
    await bouton.click();
    await expect(page.locator("body")).toHaveAttribute("data-installation", "lancée");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Navigateur pas encore prêt (première visite) : fenêtre d'attente, guide replié en « Autre méthode »,
    // puis bouton « Installer maintenant » dès que le navigateur donne son feu vert.
    await page.evaluate(() => {
      delete (Navigator.prototype as { install?: unknown }).install;
    });
    await bouton.click();
    const fenetre = page.getByRole("dialog");
    await expect(fenetre.getByRole("heading", { name: "Installer BRVM PILOT" })).toBeVisible();
    await expect(fenetre.getByRole("status")).toContainText("prépare l'installation");
    await expect(fenetre.getByText("Autre méthode : depuis le menu du navigateur")).toBeVisible();
    await expect(fenetre.locator("ol li").first()).toBeHidden();
    const feuVert = (marque: string) =>
      page.evaluate((m) => {
        const event = new Event("beforeinstallprompt") as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
        event.prompt = async () => {
          document.body.dataset.invite = m;
        };
        event.userChoice = Promise.resolve({ outcome: "accepted" });
        window.dispatchEvent(event);
      }, marque);
    // Feu vert dans les secondes qui suivent le clic : l'invite s'ouvre seule, sans second geste.
    await feuVert("automatique");
    await expect(page.locator("body")).toHaveAttribute("data-invite", "automatique");
    await expect(fenetre).toBeHidden();

    // Feu vert plus tard (geste expiré) : un bouton « Installer maintenant » apparaît dans la fenêtre.
    // Le feu vert est programmé dans la page : un appel de test entre-temps prolongerait le geste.
    await page.evaluate(() => {
      document.addEventListener(
        "click",
        () =>
          window.setTimeout(() => {
            const event = new Event("beforeinstallprompt") as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
            event.prompt = async () => {
              document.body.dataset.invite = "bouton";
            };
            event.userChoice = Promise.resolve({ outcome: "accepted" });
            window.dispatchEvent(event);
          }, 6_500),
        { once: true },
      );
    });
    await bouton.click();
    await page.waitForTimeout(7_000);
    await expect(fenetre.getByRole("button", { name: "Installer maintenant" })).toBeVisible();
    await fenetre.getByRole("button", { name: "Installer maintenant" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-invite", "bouton");
    await expect(fenetre).toBeHidden();

    // Une fois installée, le bouton disparaît.
    await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
    await expect(page.getByRole("button", { name: /Installer l'application/ })).toHaveCount(0);
  });

  test("la vidéo de présentation est sur l'accueil et sur sa page, avec un sommaire qui la lance", async ({ page, request }) => {
    await page.goto("/");
    const section = page.locator("#video");
    await expect(section.getByRole("heading", { name: "Découvrez BRVM PILOT en 4 minutes" })).toBeVisible();
    const video = section.locator("video");
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video).toHaveAttribute("poster", "/media/brvm-pilot-presentation.jpg");
    await expect(section.getByRole("button", { name: /Apprendre/ })).toBeVisible();

    await page.goto("/presentation");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("BRVM PILOT en 4 minutes");
    await expect(page.getByRole("button", { name: /Import de relevé par l'IA/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Télécharger la vidéo (MP4)" })).toHaveAttribute("href", "/media/brvm-pilot-presentation-1080p.mp4");

    // Fichiers servis par morceaux (lecture et avance rapide sans tout télécharger).
    const partial = await request.get("/media/brvm-pilot-presentation-720p.mp4", { headers: { Range: "bytes=0-1023" } });
    expect(partial.status()).toBe(206);
    expect(partial.headers()["content-type"]).toContain("video/mp4");
  });

  test("les tarifs affichent les offres en FCFA avec l'achat sur la boutique", async ({ page }) => {
    await page.goto("/tarifs");
    await expect(page.getByText(/5\s?000/).first()).toBeVisible();
    await expect(page.getByText(/30\s?000/).first()).toBeVisible();
    await expect(page.getByText(/2\s?500/)).toHaveCount(0);
    const achat = page.getByRole("link", { name: /Acheter l'e-book/ }).first();
    await expect(achat).toHaveAttribute("href", "https://digitalagency.mychariow.shop/prd_zdl29x");
    await expect(page.getByRole("link", { name: /Déjà acheté/ }).first()).toBeVisible();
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

  test("robots.txt et le plan du site guident les moteurs vers les seules pages publiques", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /admin");
    expect(robots).toContain("Disallow: /portefeuille");
    expect(robots).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const xml = await sitemap.text();
    expect(xml).toContain("/tarifs</loc>");
    expect(xml).toMatch(/\/lexique\/[a-z0-9-]+<\/loc>/);
    expect(xml).not.toMatch(/\/(admin|portefeuille|tableau-de-bord)/);
  });

  test("les pages publiques respectent les règles d'accessibilité WCAG AA (thèmes sombre et clair)", async ({ page }) => {
    test.setTimeout(120_000);
    const pages = ["/", "/presentation", "/tarifs", "/ebook", "/contact", "/mentions-legales", "/conditions", "/confidentialite", "/connexion", "/inscription", "/mot-de-passe-oublie", "/lexique/dividende"];
    expect(await problemesAccessibilite(page, pages)).toEqual([]);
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

  test("l'inscription donne un accès immédiat, sans e-mail de confirmation", async ({ page }) => {
    const email = `inscription-${Date.now()}@exemple.test`;
    await inscrire(page, email, "Inscription2026");
    await expect(page).toHaveURL(/\/bienvenue/);
    await expect(page.getByRole("heading", { name: "Bienvenue sur BRVM PILOT" })).toBeVisible();

    // Même adresse une seconde fois : message clair, pas de faux « e-mail envoyé »
    await page.context().clearCookies();
    await inscrire(page, email, "Inscription2026");
    await expect(page.getByText(/Un compte existe déjà avec cette adresse/)).toBeVisible();
  });

  test("mot de passe oublié : pas de promesse d'e-mail pendant la phase de test", async ({ page }) => {
    await page.goto("/mot-de-passe-oublie");
    await expect(page.getByText(/n'envoie pas d'e-mails/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Écrire depuis la page Contact" })).toHaveAttribute("href", "/contact");
    await expect(page.getByLabel("Adresse e-mail")).toHaveCount(0);
  });
});
