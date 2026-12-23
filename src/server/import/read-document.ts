import "server-only";
import type { z } from "zod";
import { DocumentReadError, documentReaderAvailable, extractFromDocuments, type DocumentInput } from "@/lib/ai/documents";
import { ImportFileError, MAX_IMPORT_BYTES, detectImportFile, mediaTypeOf, tabularToText, type ImportFileKind } from "@/lib/import/files";
import { createClient } from "@/lib/supabase/server";

/**
 * Lecture par l'IA d'un document envoyé par l'utilisateur (relevé, fiche de tarification).
 *  - Le fichier est lu en mémoire puis oublié : il n'est ni enregistré ni transmis ailleurs qu'au
 *    service d'IA (Claude), le temps de la lecture.
 *  - Limite quotidienne par compte, comptée dans document_imports (sans le contenu du fichier).
 */

export type ImportKind = "releve" | "tarif" | "grille_sgi";

export const DAILY_IMPORT_LIMIT: Record<ImportKind, number> = { releve: 5, tarif: 5, grille_sgi: 30 };

type Supabase = Awaited<ReturnType<typeof createClient>>;

export class ImportError extends Error {}

/** Lectures restantes aujourd'hui (journée UTC = heure d'Abidjan). */
export async function importsLeftToday(supabase: Supabase, userId: string, kind: ImportKind) {
  const since = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
  const { count } = await supabase.from("document_imports").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).gte("created_at", since);
  return Math.max(0, DAILY_IMPORT_LIMIT[kind] - (count ?? 0));
}

const LABEL: Record<ImportFileKind, string> = { pdf: "PDF", png: "image", jpeg: "image", webp: "image", gif: "image", tableur: "Excel", csv: "CSV" };

export async function readUploadedDocument<S extends z.ZodType>(opts: {
  supabase: Supabase;
  userId: string;
  kind: ImportKind;
  file: FormDataEntryValue | null;
  instructions: string;
  schema: S;
  /** Nombre de lignes lues (pour le journal) */
  countLines?: (data: z.infer<S>) => number;
}): Promise<{ data: z.infer<S>; fileKind: ImportFileKind }> {
  const { supabase, userId, kind, file } = opts;
  if (!(file instanceof File) || file.size === 0) throw new ImportError("Choisissez d'abord un fichier.");
  if (file.size > MAX_IMPORT_BYTES) throw new ImportError("Fichier trop volumineux (4 Mo au maximum). Pour une photo, réduisez sa taille ; pour un PDF, n'envoyez que les pages utiles.");
  if (!documentReaderAvailable()) throw new ImportError("La lecture par l'IA n'est pas disponible pour le moment.");
  if ((await importsLeftToday(supabase, userId, kind)) <= 0) {
    throw new ImportError(`Limite atteinte : ${DAILY_IMPORT_LIMIT[kind]} lectures par jour. Réessayez demain ou saisissez les informations à la main.`);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let fileKind: ImportFileKind;
  let documents: DocumentInput[] = [];
  let text: string | undefined;
  try {
    fileKind = detectImportFile(file.name, bytes);
    const mediaType = mediaTypeOf(fileKind);
    if (mediaType) documents = [{ data: Buffer.from(bytes).toString("base64"), mediaType }];
    else text = `Contenu du fichier « ${file.name.slice(0, 80)} » (${LABEL[fileKind]}) :\n${tabularToText(fileKind as "tableur" | "csv", bytes)}`;
  } catch (e) {
    throw new ImportError(e instanceof ImportFileError ? e.message : "Fichier illisible.");
  }

  const log = (status: "lu" | "echec", extra: { lines?: number; inputTokens?: number; outputTokens?: number } = {}) =>
    supabase.from("document_imports").insert({
      user_id: userId,
      kind,
      file_type: LABEL[fileKind],
      status,
      lines: extra.lines ?? null,
      input_tokens: extra.inputTokens ?? null,
      output_tokens: extra.outputTokens ?? null,
    });

  try {
    const res = await extractFromDocuments({ documents, text, instructions: opts.instructions, schema: opts.schema, maxTokens: 16_000, timeoutMs: 55_000 });
    await log("lu", { lines: opts.countLines?.(res.data), inputTokens: res.inputTokens, outputTokens: res.outputTokens });
    return { data: res.data, fileKind };
  } catch (e) {
    await log("echec");
    if (e instanceof DocumentReadError) {
      throw new ImportError(
        e.code === "service"
          ? "Le service d'IA ne répond pas pour le moment. Réessayez dans quelques minutes."
          : e.code === "refus"
            ? "Ce document n'a pas pu être lu par l'IA."
            : "Document illisible : envoyez une image plus nette, un PDF ou un fichier Excel.",
      );
    }
    throw new ImportError("Lecture impossible. Réessayez.");
  }
}
