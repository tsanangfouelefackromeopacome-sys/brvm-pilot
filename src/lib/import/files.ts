import * as XLSX from "xlsx";

/**
 * Fichiers envoyés pour lecture par l'IA (relevé de portefeuille, fiche de tarification).
 * Le format est reconnu d'après le contenu (et non le seul nom du fichier) :
 *  - PDF et images : transmis tels quels à l'IA ;
 *  - Excel (XLSX, XLS, ODS) et CSV : convertis en texte (une ligne par rangée, colonnes séparées
 *    par des tabulations), plus rapide et moins coûteux à lire.
 * Le fichier n'est jamais enregistré : il est lu en mémoire puis oublié.
 */

export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const MAX_ROWS_PER_SHEET = 400;
const MAX_TEXT_CHARS = 60_000;

export type ImportFileKind = "pdf" | "png" | "jpeg" | "webp" | "gif" | "tableur" | "csv";

export class ImportFileError extends Error {}

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);

export function detectImportFile(name: string, bytes: Uint8Array): ImportFileKind {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "gif";
  const lower = name.toLowerCase();
  // XLSX / ODS (archive zip) et XLS (format binaire Office)
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && /\.(xlsx|xlsm|ods)$/.test(lower)) return "tableur";
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) && /\.xls$/.test(lower)) return "tableur";
  if (/\.(csv|txt)$/.test(lower) && !bytes.subarray(0, 4096).includes(0)) return "csv";
  throw new ImportFileError("Format non pris en charge. Envoyez une photo ou capture (JPG, PNG, WEBP), un PDF, un fichier Excel (XLSX, XLS) ou un CSV.");
}

export function mediaTypeOf(kind: ImportFileKind) {
  return ({ pdf: "application/pdf", png: "image/png", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" } as const)[kind as "pdf"] ?? null;
}

function decodeText(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch {
    // Export Excel « CSV (séparateur : point-virgule) » sous Windows
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function clip(text: string) {
  return text.length > MAX_TEXT_CHARS ? `${text.slice(0, MAX_TEXT_CHARS)}\n[… document tronqué]` : text;
}

/** Contenu d'un tableur ou d'un CSV, en texte (feuilles non vides, 400 lignes au plus chacune). */
export function tabularToText(kind: "tableur" | "csv", bytes: Uint8Array): string {
  if (kind === "csv") {
    const lines = decodeText(bytes).split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) throw new ImportFileError("Le fichier CSV est vide.");
    return clip(lines.slice(0, MAX_ROWS_PER_SHEET * 2).join("\n"));
  }
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(bytes, { type: "array", cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: MAX_ROWS_PER_SHEET + 1 });
  } catch {
    throw new ImportFileError("Fichier Excel illisible ou protégé par un mot de passe.");
  }
  const parts: string[] = [];
  for (const sheetName of book.SheetNames.slice(0, 6)) {
    const sheet = book.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { FS: "\t", blankrows: false, strip: true });
    const rows = csv.split("\n").filter((l) => l.replace(/\t/g, "").trim());
    if (rows.length) parts.push(`Feuille « ${sheetName} » :\n${rows.join("\n")}`);
  }
  if (!parts.length) throw new ImportFileError("Le fichier Excel ne contient aucune donnée.");
  return clip(parts.join("\n\n"));
}
