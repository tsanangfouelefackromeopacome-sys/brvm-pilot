import { getDocumentProxy } from "unpdf";
import type { PdfPage } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Extrait le texte d'un PDF avec la position de chaque cellule (en points, origine en bas à gauche).
 * Lit la synthèse, les actions, les obligations et la page « Opérations en cours » ; s'arrête
 * avant les carnets d'ordres et la liste des OPCVM, qui ne sont pas repris.
 */
export async function extractPdfPages(data: Uint8Array, maxPages = 14): Promise<PdfPage[]> {
  const pdf = await getDocumentProxy(data);
  try {
    const pages: PdfPage[] = [];
    const last = Math.min(pdf.numPages, maxPages);
    for (let n = 1; n <= last; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const items: PdfPage = [];
      for (const it of content.items) {
        if (!("str" in it)) continue;
        const s = it.str.replace(/\s+/g, " ").trim();
        if (!s) continue;
        items.push({ s, x: round1(it.transform[4]), y: round1(it.transform[5]), w: round1(it.width) });
      }
      // Carnet d'ordres (« MARCHE DES ACTIONS » en titre de page) : fin de la partie utile
      if (n > 1 && items.some((i) => i.s === "MARCHE DES ACTIONS")) break;
      pages.push(items);
      if (items.some((i) => i.s === "OPERATIONS EN COURS")) break;
    }
    return pages;
  } finally {
    await pdf.cleanup?.();
  }
}
