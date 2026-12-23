import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { ImportFileError, detectImportFile, tabularToText } from "./files";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0x20)]);

describe("detectImportFile", () => {
  it("reconnaît le format d'après le contenu", () => {
    expect(detectImportFile("releve.pdf", bytes(0x25, 0x50, 0x44, 0x46, 0x2d))).toBe("pdf");
    expect(detectImportFile("capture", bytes(0x89, 0x50, 0x4e, 0x47))).toBe("png");
    expect(detectImportFile("photo.JPG", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(detectImportFile("x.webp", bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe("webp");
    expect(detectImportFile("releve.xlsx", bytes(0x50, 0x4b, 0x03, 0x04))).toBe("tableur");
    expect(detectImportFile("releve.xls", bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1))).toBe("tableur");
    expect(detectImportFile("releve.csv", new TextEncoder().encode("Titre;Quantité\nSNTS;10"))).toBe("csv");
  });

  it("refuse un faux PDF, une archive quelconque ou un binaire nommé .csv", () => {
    expect(() => detectImportFile("releve.pdf", bytes(0x4d, 0x5a))).toThrow(ImportFileError);
    expect(() => detectImportFile("archive.zip", bytes(0x50, 0x4b, 0x03, 0x04))).toThrow(ImportFileError);
    expect(() => detectImportFile("x.csv", new Uint8Array([0x41, 0x00, 0x42]))).toThrow(ImportFileError);
  });
});

describe("tabularToText", () => {
  it("CSV en UTF-8 ou en Windows-1252 (export Excel)", () => {
    expect(tabularToText("csv", new TextEncoder().encode("\uFEFFTitre;Quantité\nSNTS;10\n\n"))).toBe("Titre;Quantité\nSNTS;10");
    const latin = new Uint8Array([0x54, 0x69, 0x74, 0x72, 0x65, 0x3b, 0x51, 0x75, 0x61, 0x6e, 0x74, 0x69, 0x74, 0xe9]);
    expect(tabularToText("csv", latin)).toBe("Titre;Quantité");
  });

  it("Excel : une ligne par rangée, colonnes séparées par des tabulations", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Valeur", "Quantité", "PRU"], ["SONATEL", 280, 2500], [], ["ORANGE CI", 15, 14000]]), "Portefeuille");
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect(tabularToText("tableur", new Uint8Array(out))).toBe("Feuille « Portefeuille » :\nValeur\tQuantité\tPRU\nSONATEL\t280\t2500\nORANGE CI\t15\t14000");
  });

  it("signale un fichier vide ou illisible", () => {
    expect(() => tabularToText("csv", new TextEncoder().encode("\n\n"))).toThrow(ImportFileError);
    expect(() => tabularToText("tableur", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).toThrow(ImportFileError);
  });
});
