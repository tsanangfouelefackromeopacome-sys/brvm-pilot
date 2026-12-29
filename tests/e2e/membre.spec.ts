import { problemesAccessibilite } from "./accessibilite";
import { expect, test } from "./fixtures";

test.describe("Membre", () => {
  test("les pages de l'espace membre respectent les règles d'accessibilité WCAG AA (thèmes sombre et clair)", async ({ page }) => {
    test.setTimeout(240_000);
    const pages = [
      "/tableau-de-bord", "/marche", "/marche/SNTS", "/marche/obligations", "/marche/opcvm", "/marche/bilans", "/ma-selection", "/portefeuille", "/portefeuille/importer", "/dividendes",
      "/outils", "/outils/carte-du-marche", "/outils/classement", "/outils/comparer-des-actions", "/outils/si-j-avais-investi", "/outils/fourchette-de-cours", "/outils/interets-composes",
      "/outils/largeur-du-marche", "/outils/obligations", "/outils/plus-ou-moins-value", "/outils/profil-investisseur",
      "/outils/vivre-de-ses-dividendes", "/inspiration", "/inspiration/lexique", "/inspiration/quiz", "/inspiration/archives",
      "/inspiration/favoris", "/academie", "/academie/comprendre-la-brvm", "/academie/comprendre-la-brvm/quest-ce-que-la-brvm",
      "/videotheque", "/assistant", "/actualites", "/actualites/societes", "/actualites/agrees", "/notifications", "/profil",
      "/abonnement",
    ];
    expect(await problemesAccessibilite(page, pages)).toEqual([]);
  });

  test("le tableau de bord et le marché s'affichent, les données de démonstration sont signalées", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/marche");
    await expect(page.getByText(/démonstration/i).first()).toBeVisible();
  });

  test("l'onglet Obligations du marché s'ouvre ; un code inconnu mène à une page introuvable", async ({ page }) => {
    await page.goto("/marche");
    await page.getByRole("navigation", { name: "Rubriques du marché" }).getByRole("link", { name: "Obligations" }).click();
    await expect(page).toHaveURL(/\/marche\/obligations$/);
    await expect(page.getByRole("heading", { level: 1, name: "Obligations" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Rubriques du marché" }).getByRole("link", { name: "Obligations" })).toHaveAttribute("aria-current", "page");
    // Base de test : aucune obligation tant qu'aucun BOC réel n'est importé
    await expect(page.getByText(/Aucune obligation enregistrée|Toutes les obligations cotées/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Comprendre une obligation" })).toBeVisible();
    await page.goto("/marche/obligations/zzzz-o999");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });

  test("l'onglet OPCVM du marché s'ouvre ; un fonds inconnu mène à une page introuvable", async ({ page }) => {
    await page.goto("/marche/obligations");
    const tabs = page.getByRole("navigation", { name: "Rubriques du marché" });
    await tabs.getByRole("link", { name: "OPCVM" }).click();
    await expect(page).toHaveURL(/\/marche\/opcvm$/);
    await expect(page.getByRole("heading", { level: 1, name: "OPCVM : FCP et SICAV" })).toBeVisible();
    await expect(tabs.getByRole("link", { name: "OPCVM" })).toHaveAttribute("aria-current", "page");
    // Base de test : aucun fonds tant qu'aucun BOC réel n'est importé
    await expect(page.getByText(/Aucun OPCVM enregistré|Tous les OPCVM publiés dans le BOC/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Comprendre les OPCVM" })).toBeVisible();
    await page.goto("/marche/opcvm/fcp-inconnu-zzz");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await page.goto("/marche/opcvm/Pas%20valide");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });

  test("les bilans en image ont leur onglet dans le marché ; un bilan inconnu mène à la page introuvable", async ({ page }) => {
    await page.goto("/marche/bilans");
    const tabs = page.getByRole("navigation", { name: "Rubriques du marché" });
    await expect(tabs.getByRole("link", { name: "Bilans en image" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Bilans des séances" })).toBeVisible();
    for (const path of ["/marche/bilans/seance-1999-01-04", "/marche/bilans/pas-valide", "/partage/bilan/mois-1999-01"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    }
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

  test("la citation du jour s'ouvre avec la signature du fondateur, l'image à télécharger et la vidéo", async ({ page, request, playwright, baseURL }) => {
    await page.goto("/inspiration");
    await expect(page.getByText("Roméo Pacôme Tsanang").first()).toBeVisible();
    await page.getByRole("link", { name: "Voir l'image à partager" }).click();
    await expect(page).toHaveURL(/\/inspiration\/citations\/[0-9a-f-]{36}$/);
    const img = page.getByRole("img", { name: /^Image de la citation/ });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1080);
    await expect(page.getByText("@mrl’opulence").first()).toBeVisible();

    const href = await page.getByRole("link", { name: "Télécharger l'image" }).getAttribute("href");
    expect(href).toMatch(/\/carte\.png\?v=\d+\.\d+&telecharger=1$/);
    const file = await request.get(href!);
    expect(file.headers()["content-type"]).toBe("image/png");
    expect(file.headers()["content-disposition"]).toMatch(/^attachment; filename="citation-[a-z0-9-]+\.png"$/);

    // L'image d'une citation publiée est lisible sans compte (statuts, aperçu des liens), mise en cache
    const anon = await playwright.request.newContext({ baseURL });
    const card = await anon.get(href!.replace("&telecharger=1", ""));
    expect(card.status()).toBe(200);
    expect(card.headers()["cache-control"]).toContain("immutable");
    const stale = await anon.get(href!.replace(/v=[\d.]+/, "v=1"), { maxRedirects: 0 });
    expect(stale.status()).toBe(307);
    expect((await anon.get("/api/citations/00000000-0000-4000-8000-000000000000/carte.png")).status()).toBe(404);
    await anon.dispose();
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

  test("calculateurs : les chiffres réels d'une action se reprennent d'un clic, avec leur source", async ({ page }) => {
    await page.goto("/outils/vivre-de-ses-dividendes");
    await expect(page.getByText("Utiliser les chiffres réels d'une action")).toBeVisible();
    await page.locator("#vd-action").selectOption("SNTS");
    await expect(page.getByText("Dernier cours", { exact: true })).toBeVisible();
    await expect(page.getByText(/Source : Bulletin Officiel de la Cote/)).toBeVisible();
    const use = page.getByRole("button", { name: /Utiliser rendement net de SNTS/ });
    if (await use.count()) {
      await use.click();
      await expect(page.locator("#vd-rendement")).not.toHaveValue("7");
      await expect(page.getByText("Rendement net de SNTS repris dans « Rendement net attendu ».", { exact: true })).toBeVisible();
    }
    // Rien n'est repris sans clic : le taux des intérêts composés reste celui de l'utilisateur
    await page.goto("/outils/interets-composes");
    await page.locator("#ic-action").selectOption("SNTS");
    await expect(page.locator("#ic-taux")).toHaveValue("8");
  });

  test("santé du portefeuille : constats chiffrés et comparaison avec le BRVM Composite, sans conseil", async ({ page }) => {
    await page.goto("/portefeuille");
    const sante = page.locator("section", { has: page.getByRole("heading", { name: "Santé du portefeuille" }) }).first();
    await expect(sante.getByText(/représente [\d,]+\s%\sde la valeur du portefeuille/)).toBeVisible();
    await expect(sante.getByText(/sociétés?, dans \d+ secteurs? sur les \d+ de la cote/)).toBeVisible();
    await expect(sante.getByRole("heading", { name: /Face au BRVM Composite depuis votre premier achat/ })).toBeVisible();
    await expect(sante.getByText("jamais un conseil d'achat ou de vente", { exact: false })).toBeVisible();
    await expect(sante.getByRole("link", { name: "Comprendre la diversification" })).toHaveAttribute("href", "/academie/construire-un-portefeuille/diversifier-intelligemment");
  });

  test("entraînement : la leçon mène à la fenêtre d'argent fictif, jamais sans grille de frais réelle", async ({ page }) => {
    await page.goto("/academie/debuter-en-bourse/passer-son-premier-ordre");
    const pratique = page.getByRole("complementary", { name: /Passer à la pratique/ });
    await pratique.getByRole("link", { name: "S'entraîner" }).click();
    await expect(page).toHaveURL(/entrainement=nouveau/);
    const dialog = page.getByRole("dialog", { name: "S'entraîner avec de l'argent fictif" });
    await expect(dialog).toBeVisible();
    // La base de démonstration n'a aucune grille de SGI : pas de portefeuille fictif avec des frais inventés
    await expect(dialog.getByText(/grilles tarifaires des SGI ne sont pas encore disponibles/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Ouvrir le portefeuille" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Fermer" }).first().click();
    await expect(page).toHaveURL(/\/portefeuille$/);
    // Les vrais portefeuilles restent affichés à part
    await expect(page.getByRole("heading", { level: 1, name: "Mon portefeuille" })).toBeVisible();
  });

  test("l'espace d'administration est introuvable pour un membre", async ({ page }) => {
    // Le rendu étant diffusé en flux, le code HTTP peut rester 200 : on vérifie le contenu.
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
    await expect(page.getByText("Espace administrateur")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Utilisateurs" })).toHaveCount(0);
  });
  test("offres et abonnement : accessible depuis le menu, formules détaillées, ancienne adresse redirigée", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await page.getByRole("navigation", { name: "Navigation principale" }).first().getByRole("link", { name: "Offres et abonnement" }).click();
    await expect(page).toHaveURL(/\/abonnement$/);
    await expect(page.getByRole("heading", { level: 1, name: "Offres et abonnement" })).toBeVisible();
    const formules = page.getByRole("region", { name: "Les formules" });
    for (const nom of ["Gratuit", "Premium + e-book", "Accompagnement"]) await expect(formules.getByRole("heading", { level: 3, name: nom })).toBeVisible();
    // Le contenu de chaque formule est détaillé, comme sur la page Tarifs
    await expect(formules.getByRole("region", { name: "Gratuit" }).getByRole("listitem").first()).toBeVisible();
    await expect(formules.getByRole("region", { name: "Gratuit" }).getByText("Votre formule", { exact: true })).toBeVisible();
    await page.goto("/profil/abonnement?offre=premium");
    await expect(page).toHaveURL(/\/abonnement\?offre=premium$/);
  });

  test("abonnement : le numéro de commande est enregistré en attente, puis la demande peut être annulée", async ({ page }) => {
    await page.goto("/abonnement");
    await expect(page.getByText(/12 mois d'accès/).first()).toBeVisible();
    // Une demande restée d'un essai précédent est d'abord annulée
    if (await page.getByRole("button", { name: "Annuler la demande" }).isVisible()) {
      await page.getByRole("button", { name: "Annuler la demande" }).click();
      await page.getByRole("button", { name: "Confirmer" }).click();
      await expect(page.getByText("Demande annulée.")).toBeVisible();
      await page.reload();
    }
    await page.getByLabel("Code reçu après l'achat").fill(`SALTESTE2E${Date.now()}`);
    await page.getByLabel(/Je confirme avoir acheté cette offre/).check();
    await page.getByRole("button", { name: "Activer mon accès" }).click();
    await expect(page.getByText(/Numéro de commande enregistré/).first()).toBeVisible();

    await page.reload();
    await expect(page.getByText(/s'active automatiquement dès que la boutique confirme l'achat/)).toBeVisible();
    await page.getByRole("button", { name: "Annuler la demande" }).click();
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByText("Demande annulée.")).toBeVisible();
  });

  test("outils : l'onglet s'ouvre depuis le menu et les calculs donnent les bons montants", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await page.getByRole("link", { name: "Outils", exact: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Outils" })).toBeVisible();

    // Obligation : 10 000 FCFA à 6,4 % sur 4 ans, amortissement constant annuel → 1 600 FCFA d'intérêts
    await page.goto("/outils/obligations");
    await expect(page.getByText("Total reçu (intérêts nets + capital)")).toBeVisible();
    await expect(page.locator("dl").getByText(/^11\s600 FCFA$/)).toBeVisible();

    // Vivre de ses dividendes : 3 600 000 FCFA par an à 7 % → 51 428 571 FCFA
    await page.goto("/outils/vivre-de-ses-dividendes");
    await expect(page.locator("dl").getByText(/^51\s428\s571 FCFA$/)).toBeVisible();

    // Fourchette : un cours de référence de 4 500 FCFA donne 4 165 à 4 835 FCFA
    await page.goto("/outils/fourchette-de-cours");
    await page.getByLabel("Cours de référence").fill("4500");
    await expect(page.locator("strong", { hasText: /^4\s165 FCFA$/ })).toBeVisible();
    await expect(page.locator("strong", { hasText: /^4\s835 FCFA$/ })).toBeVisible();

    // Profil : toutes les réponses donnent un résultat, sans rien enregistrer
    await page.goto("/outils/profil-investisseur");
    for (const fieldset of await page.locator("fieldset").all()) await fieldset.locator("input[type=radio]").first().check();
    await page.getByRole("button", { name: "Voir mon profil" }).click();
    await expect(page.getByText("Avant d'investir en actions")).toBeVisible();
    await expect(page.getByText(/Profil\s+prudent/)).toBeVisible();
  });

  test("alertes de cours : aucun bouton sur des cours fictifs ; avec des cours réels, créer puis supprimer une alerte", async ({ page }) => {
    await page.goto("/marche/SNTS");
    const button = page.getByRole("button", { name: /^Alerte/ });
    if (await page.getByText(/cours fictifs/i).first().isVisible()) {
      // Les alertes ne portent que sur des cours officiels : pas de bouton sans fonction
      await expect(button).toHaveCount(0);
      return;
    }
    await button.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Seuil (en FCFA)").fill("999000");
    await dialog.getByRole("button", { name: "Créer l'alerte" }).click();
    await expect(dialog.getByText(/Le cours monte au-dessus de 999\s000 FCFA/)).toBeVisible();
    await dialog.getByRole("button", { name: /Supprimer l'alerte « Le cours monte au-dessus de 999\s000 FCFA »/ }).click();
    await expect(page.getByText("Alerte supprimée.")).toBeVisible();
    await expect(dialog.getByText(/999\s000 FCFA/)).toHaveCount(0);
  });

  test("ma sélection : suivre un secteur et une société, voir l'analyse pédagogique, puis tout retirer", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await page.getByRole("link", { name: "Ma sélection", exact: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Ma sélection" })).toBeVisible();
    // Le membre de démonstration suit déjà des sociétés : tableau et remarques s'affichent
    await expect(page.getByRole("heading", { name: "Mes sociétés" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ce que disent les chiffres" })).toBeVisible();

    // Secteur : le premier secteur de la cote est ajouté puis retiré
    const sector = page.getByRole("list", { name: "Secteurs de la cote" }).getByRole("button").first();
    await expect(sector).toHaveAttribute("aria-pressed", "false");
    await sector.click();
    await expect(sector).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: "Mes secteurs" })).toBeVisible();

    // Société : recherche puis suivi d'une société absente de la sélection
    await page.getByLabel("Rechercher une société cotée").fill("ETIT");
    await page.getByRole("listitem").filter({ hasText: "ETIT" }).getByRole("button", { name: "Suivre ETIT : ajouter aux favoris" }).click();
    await expect(page.getByRole("table").getByRole("link", { name: "ETIT", exact: true })).toBeVisible();

    // Remise en l'état
    await page.getByRole("table").getByRole("button", { name: "Retirer ETIT des favoris" }).click();
    await expect(page.getByRole("table").getByRole("link", { name: "ETIT", exact: true })).toHaveCount(0);
    await sector.click();
    await expect(sector).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("heading", { name: "Mes secteurs" })).toHaveCount(0);
  });
  test("acteurs agréés : les SGO suivent les SGI, la fiche s'ouvre, le membre note puis retire son avis", async ({ page }) => {
    await page.goto("/actualites/agrees");
    await expect(page.getByRole("heading", { level: 1, name: "Acteurs agréés par l'AMF-UMOA" })).toBeVisible();
    const cards = page.getByRole("button", { name: /Voir la fiche et les avis/ });
    // La liste officielle n'est pas dans les données de démonstration : elle vient de la tâche planifiée
    test.skip((await cards.count()) === 0, "Liste AMF-UMOA absente de la base locale");

    const filters = page.getByRole("navigation", { name: "Types d'acteurs" }).getByRole("link");
    const labels = await filters.allTextContents();
    if (labels.includes("SGO")) expect(labels.indexOf("SGO")).toBe(labels.indexOf("SGI") + 1);

    // Le site publié par l'AMF-UMOA s'ouvre directement depuis la carte, dans un nouvel onglet
    const site = page.getByRole("link", { name: /\(site de .+, nouvel onglet\)/ }).first();
    if (await site.count()) {
      await expect(site).toHaveAttribute("href", /^https?:\/\/[^/]+\.[a-z]{2,}/);
      await expect(site).toHaveAttribute("target", "_blank");
    }

    await page.getByRole("link", { name: "Pays", exact: true }).click();
    await expect(page).toHaveURL(/tri=pays/);

    await cards.first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Agréé par l'AMF-UMOA")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Avis des membres" })).toBeVisible();
    await dialog.getByRole("radio", { name: /^5 étoiles/ }).click();
    await dialog.getByRole("button", { name: "Publier ma note" }).click();
    await expect(page.getByText("Merci ! Votre note est enregistrée.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Retirer mon avis" })).toBeVisible();

    // Remise en l'état
    await dialog.getByRole("button", { name: "Retirer mon avis" }).click();
    await expect(page.getByText("Votre avis a été retiré.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Publier ma note" })).toBeVisible();
  });
  test("vidéos BRVM : la rubrique s'ouvre depuis le menu, deux blocs, lecture dans l'application", async ({ page }) => {
    await page.goto("/tableau-de-bord");
    await page.getByRole("link", { name: "Vidéos BRVM", exact: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Vidéos BRVM" })).toBeVisible();
    const founder = page.getByRole("heading", { level: 2, name: /Les vidéos de Roméo Pacôme Tsanang/ });
    const others = page.getByRole("heading", { level: 2, name: /Les autres vidéos sur la BRVM/ });
    await expect(founder).toBeVisible();
    await expect(others).toBeVisible();
    // Les vidéos du fondateur viennent en premier
    expect((await founder.boundingBox())!.y).toBeLessThan((await others.boundingBox())!.y);
    await expect(page.getByRole("navigation", { name: "Thèmes des vidéos" }).getByRole("link", { name: /Tous les thèmes/ })).toBeVisible();

    // Les vidéos sont trouvées par la tâche planifiée (absentes d'une base locale neuve)
    const videos = page.locator("main").getByRole("button", { name: /./ }).filter({ has: page.locator("img") });
    test.skip((await videos.count()) === 0, "Aucune vidéo collectée dans la base locale");
    await videos.first().click();
    const player = page.getByRole("dialog").locator("iframe");
    await expect(player).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}\?/);
    await expect(page.getByRole("dialog").getByRole("link", { name: /Voir sur YouTube/ })).toHaveAttribute("href", /^https:\/\/www\.youtube\.com\/watch\?v=/);
  });

  test("vidéos BRVM : un parcours pour débuter se suit dans l'ordre, vidéo par vidéo", async ({ page }) => {
    await page.goto("/videotheque");
    const courses = page.getByRole("heading", { level: 2, name: /Pour bien débuter/ });
    // Les parcours sont remplis par la tâche planifiée (absents d'une base locale neuve)
    test.skip((await courses.count()) === 0, "Aucun parcours collecté dans la base locale");
    // Entre les vidéos du fondateur et celles des autres chaînes
    const founderY = (await page.getByRole("heading", { level: 2, name: /Les vidéos de Roméo Pacôme Tsanang/ }).boundingBox())!.y;
    const othersY = (await page.getByRole("heading", { level: 2, name: /Les autres vidéos sur la BRVM/ }).boundingBox())!.y;
    const coursesY = (await courses.boundingBox())!.y;
    expect(coursesY).toBeGreaterThan(founderY);
    expect(coursesY).toBeLessThan(othersY);

    await page.getByRole("button", { name: "Commencer le parcours" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/vidéo 1 sur \d+/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Précédente/ })).toBeDisabled();
    const first = await dialog.locator("iframe").getAttribute("src");
    await dialog.getByRole("button", { name: /Suivante/ }).click();
    await expect(dialog.getByText(/vidéo 2 sur \d+/)).toBeVisible();
    await expect(dialog.locator("iframe")).not.toHaveAttribute("src", first!);
    await expect(dialog.getByRole("button", { name: /Précédente/ })).toBeEnabled();
  });
});
