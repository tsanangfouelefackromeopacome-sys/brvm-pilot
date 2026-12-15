import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { actorWebsite } from "@/lib/news/actors";
import { classifyFetchError, classifyHttpStatus, LINK_CHECK_TIMEOUT_MS, type LinkCheck } from "@/lib/news/link-check";
import type { Database } from "@/lib/supabase/database.types";

const USER_AGENT = "BRVM-PILOT/1.0 (controle hebdomadaire des liens; +https://brvmpilot.vercel.app)";
const WORKERS = 8;
const RECHECK_AFTER_MS = 6 * 24 * 3600_000;

/** Ouvre la page d'accueil (une seule requête, redirections suivies, corps non lu). */
export async function probeWebsite(url: string): Promise<LinkCheck> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(LINK_CHECK_TIMEOUT_MS),
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    await res.body?.cancel().catch(() => undefined);
    return classifyHttpStatus(res.status);
  } catch (error) {
    return classifyFetchError(error);
  }
}

export interface ActorLinksResult {
  checked: number;
  ok: number;
  failing: number;
  remaining: number;
}

/**
 * Contrôle du site affiché de chaque acteur actif. Sans `force`, seuls les sites non contrôlés
 * depuis 6 jours le sont (le second passage planifié reprend ceux que le premier n'a pas eu le
 * temps de voir). S'arrête de prendre de nouveaux sites après `deadlineMs`.
 */
export async function checkActorWebsites(
  db: SupabaseClient<Database>,
  { force = false, deadlineMs = 45_000 }: { force?: boolean; deadlineMs?: number } = {},
): Promise<ActorLinksResult> {
  const stopAt = Date.now() + deadlineMs;
  const { data, error } = await db
    .from("market_actors")
    .select("id, website, website_verified, website_hidden, email, phone, head_office, website_checked_at, website_failing_since")
    .eq("is_active", true);
  if (error) throw new Error(`acteurs agréés : ${error.message}`);
  const due = (data ?? [])
    .map((a) => ({ ...a, url: actorWebsite(a)?.url ?? null }))
    .filter((a): a is typeof a & { url: string } => {
      if (!a.url) return false;
      return force || !a.website_checked_at || Date.parse(a.website_checked_at) < Date.now() - RECHECK_AFTER_MS;
    })
    .sort((a, b) => (a.website_checked_at ?? "").localeCompare(b.website_checked_at ?? ""));

  const result: ActorLinksResult = { checked: 0, ok: 0, failing: 0, remaining: 0 };
  let next = 0;
  const worker = async () => {
    while (next < due.length && Date.now() < stopAt) {
      const actor = due[next++];
      const check = await probeWebsite(actor.url);
      const now = new Date().toISOString();
      const { error: updateError } = await db
        .from("market_actors")
        .update({
          website_check_status: check.status,
          website_check_note: check.note,
          website_checked_at: now,
          website_failing_since: check.status === "erreur" ? (actor.website_failing_since ?? now) : null,
        })
        .eq("id", actor.id);
      if (updateError) throw new Error(`contrôle des liens : ${updateError.message}`);
      result.checked += 1;
      if (check.status === "ok") result.ok += 1;
      else result.failing += 1;
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, worker));
  result.remaining = due.length - result.checked;
  return result;
}
