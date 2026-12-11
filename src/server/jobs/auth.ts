import "server-only";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/** Vérifie l'en-tête Authorization: Bearer <CRON_SECRET> (comparaison à temps constant). */
export function verifyCronRequest(request: Request): Response | null {
  const secret = serverEnv().CRON_SECRET;
  if (!secret || secret.length < 16) {
    return Response.json({ error: "Tâches planifiées non configurées (CRON_SECRET absent ou trop court)." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return Response.json({ error: "Non autorisé." }, { status: 401 });
  return null;
}
