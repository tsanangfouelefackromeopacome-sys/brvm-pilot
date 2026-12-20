import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import type { FundPdfPage, PdfLine, PdfPage } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;

type PdfDocument = Awaited<ReturnType<typeof getDocumentProxy>>;
type PdfPageProxy = Awaited<ReturnType<PdfDocument["getPage"]>>;

/** Titre des pages « OPCVM » du bulletin (valeurs liquidatives des FCP et SICAV). */
export const FUND_PAGE_TITLE = /^OPCVM ?: ?FONDS COMMUNS DE PLACEMENT/i;
/** Les pages OPCVM sont en fin de bulletin : on remonte au plus ce nombre de pages depuis la fin. */
const FUND_PAGES_SCAN = 6;

async function pageItems(page: PdfPageProxy): Promise<PdfPage> {
  const content = await page.getTextContent();
  const items: PdfPage = [];
  for (const it of content.items) {
    if (!("str" in it)) continue;
    const s = it.str.replace(/\s+/g, " ").trim();
    if (!s) continue;
    items.push({ s, x: round1(it.transform[4]), y: round1(it.transform[5]), w: round1(it.width) });
  }
  return items;
}

/**
 * Extrait le texte d'un PDF avec la position de chaque cellule (en points, origine en bas à gauche).
 * Lit la synthèse, les actions, les obligations et la page « Opérations en cours » ; s'arrête
 * avant les carnets d'ordres.
 */
async function bocPages(pdf: PdfDocument, maxPages: number): Promise<PdfPage[]> {
  const pages: PdfPage[] = [];
  const last = Math.min(pdf.numPages, maxPages);
  for (let n = 1; n <= last; n++) {
    const items = await pageItems(await pdf.getPage(n));
    // Carnet d'ordres (« MARCHE DES ACTIONS » en titre de page) : fin de la partie utile
    if (n > 1 && items.some((i) => i.s === "MARCHE DES ACTIONS")) break;
    pages.push(items);
    if (items.some((i) => i.s === "OPERATIONS EN COURS")) break;
  }
  return pages;
}

/**
 * Traits fins (bordures des cellules) dessinés sur une page : ils délimitent les lignes du
 * tableau et les groupes de fonds d'une même société de gestion. Les chemins sont lus dans la
 * liste des opérations de dessin du PDF, dans le même repère que le texte.
 */
export function thinLines(ops: { fnArray: number[]; argsArray: unknown[] }, OPS: Record<string, number>): PdfLine[] {
  const draw = new Set(
    ["stroke", "closeStroke", "fill", "eoFill", "fillStroke", "eoFillStroke", "closeFillStroke", "closeEOFillStroke"].map((k) => OPS[k]),
  );
  const lines: PdfLine[] = [];
  const seen = new Set<string>();
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack: number[][] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) {
      const [a, b, c, d, e, f] = ops.argsArray[i] as number[];
      const [A, B, C, D, E, F] = ctm;
      ctm = [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F];
    } else if (fn === OPS.constructPath) {
      const args = ops.argsArray[i] as [number, unknown, ArrayLike<number> | null];
      const box = args?.[2];
      // Repère tourné : pas un trait de tableau
      if (!draw.has(args?.[0]) || !box || box.length < 4 || ctm[1] !== 0 || ctm[2] !== 0) continue;
      const xs = [box[0] * ctm[0] + ctm[4], box[2] * ctm[0] + ctm[4]];
      const ys = [box[1] * ctm[3] + ctm[5], box[3] * ctm[3] + ctm[5]];
      const line = { x0: round1(Math.min(...xs)), y0: round1(Math.min(...ys)), x1: round1(Math.max(...xs)), y1: round1(Math.max(...ys)) };
      const w = line.x1 - line.x0;
      const h = line.y1 - line.y0;
      // Chaque bordure est souvent dessinée deux fois (remplissage puis contour)
      const key = `${line.x0},${line.y0},${line.x1},${line.y1}`;
      if (((h <= 1.5 && w >= 3) || (w <= 1.5 && h >= 3)) && !seen.has(key)) {
        seen.add(key);
        lines.push(line);
      }
    }
  }
  return lines;
}

/** Pages OPCVM (fin du bulletin) : texte positionné et traits du tableau. */
async function fundPages(pdf: PdfDocument): Promise<FundPdfPage[]> {
  const { OPS } = await getResolvedPDFJS();
  const found: FundPdfPage[] = [];
  const first = Math.max(1, pdf.numPages - FUND_PAGES_SCAN + 1);
  for (let n = pdf.numPages; n >= first; n--) {
    const page = await pdf.getPage(n);
    const items = await pageItems(page);
    if (!items.some((i) => FUND_PAGE_TITLE.test(i.s))) {
      if (found.length) break;
      continue;
    }
    const ops = await page.getOperatorList();
    found.unshift({ items, lines: thinLines(ops, OPS as unknown as Record<string, number>) });
  }
  return found;
}

export async function extractPdfPages(data: Uint8Array, maxPages = 14): Promise<PdfPage[]> {
  return (await extractBocPdf(data, { maxPages, funds: false })).pages;
}

/** Lecture d'un bulletin : pages des actions et obligations, puis pages OPCVM (fin du document). */
export async function extractBocPdf(
  data: Uint8Array,
  opts: { maxPages?: number; funds?: boolean } = {},
): Promise<{ pages: PdfPage[]; fundPages: FundPdfPage[]; fundError?: string }> {
  const pdf = await getDocumentProxy(data);
  try {
    const pages = await bocPages(pdf, opts.maxPages ?? 14);
    if (opts.funds === false) return { pages, fundPages: [] };
    // Lecture séparée : une page OPCVM illisible n'empêche pas l'import des actions
    try {
      return { pages, fundPages: await fundPages(pdf) };
    } catch (error) {
      return { pages, fundPages: [], fundError: error instanceof Error ? error.message : "lecture impossible" };
    }
  } finally {
    await pdf.cleanup?.();
  }
}
