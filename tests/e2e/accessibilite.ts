import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/** Règles WCAG 2.2 niveaux A et AA (contrastes, noms des boutons et liens, formulaires, clavier…). */
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Contrôle d'accessibilité automatique (axe) de chaque page, en thème sombre puis clair.
 * Renvoie la liste des problèmes trouvés (vide si tout est conforme) pour un message
 * d'échec lisible : thème, page, règle, nombre d'éléments et premier élément en cause.
 */
export async function problemesAccessibilite(page: Page, chemins: string[]) {
  const problemes: string[] = [];
  for (const theme of ["dark", "light"]) {
    await page.goto(chemins[0]);
    await page.evaluate((t) => localStorage.setItem("theme", t), theme);
    for (const chemin of chemins) {
      await page.goto(chemin);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      for (const v of violations) {
        problemes.push(`${theme} ${chemin} : ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ") ?? ""}`);
      }
    }
  }
  return problemes;
}
