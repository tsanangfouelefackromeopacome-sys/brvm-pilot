import { test as base, expect, type Page } from "@playwright/test";

/**
 * Attend que React ait mis en place tout le contenu envoyé en flux par le serveur.
 *
 * Pendant le chargement d'une page, Next.js envoie d'abord le squelette de `loading.tsx`,
 * puis la page dans un bloc caché `<div hidden id="S:0">`. React 19.2 ne le met pas en place
 * tout de suite : il regroupe ces révélations et attend jusqu'à 300 ms (davantage juste
 * après le début de la navigation) pour éviter les clignotements. Si React affiche la page
 * entre-temps, le bloc caché reste quelques instants dans le document : chaque texte de la
 * page y figure alors deux fois (une fois visible, une fois caché). Le visiteur ne voit
 * rien, mais les sélecteurs stricts de Playwright, qui comptent aussi les éléments cachés,
 * trouvent deux éléments au lieu d'un.
 *
 * On attend donc que plus aucun bloc `S:…` ne reste dans le document : c'est l'état stable
 * de la page, celui que voit le visiteur.
 */
export async function waitForStreamedContent(page: Page) {
  await page.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'), undefined, { timeout: 15_000 });
}

/**
 * `test` de Playwright où `page.goto` et `page.reload` attendent la mise en place du
 * contenu diffusé en flux. Pour un chargement complet déclenché autrement (formulaire GET,
 * par exemple), appeler `waitForStreamedContent` après la navigation.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (...args: Parameters<Page["goto"]>) => {
      const response = await goto(...args);
      await waitForStreamedContent(page);
      return response;
    };
    page.reload = async (...args: Parameters<Page["reload"]>) => {
      const response = await reload(...args);
      await waitForStreamedContent(page);
      return response;
    };
    await provide(page);
  },
});

export { expect };
