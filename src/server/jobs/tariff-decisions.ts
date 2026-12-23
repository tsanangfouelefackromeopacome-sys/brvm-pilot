import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { documentReaderAvailable, extractFromDocuments } from "@/lib/ai/documents";
import { matchBroker } from "@/lib/brokers/match";
import {
  BRVM_DECISIONS_PATH,
  BRVM_FILES_PREFIX,
  TARIFF_DECISION_INSTRUCTIONS,
  canAutoApply,
  decisionSourceLabel,
  interpretTariffDecision,
  parseTariffDecisions,
  tariffDecisionSchema,
  type TariffProposal,
} from "@/lib/market/brvm-pages/tariff-decisions";
import { BRVM_ORIGIN } from "@/lib/news/official/brvm";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";
import { alertAdmins } from "./boc-import";
import { brvmClient } from "./dividends-sync";

/**
 * Veille des grilles tarifaires des SGI (deux fois par semaine, voir vercel.json) :
 *  1. relit la première page des décisions de l'AMF-UMOA sur brvm.org (une seule requête) ;
 *  2. enregistre chaque nouvelle « Homologation des tarifs » d'une SGI ;
 *  3. fait lire le PDF par l'IA (grille complète, ligne par ligne) ;
 *  4. applique la grille sans intervention quand tout concorde (SGI reconnue, courtage plausible,
 *     annexe complète, décision plus récente) ; sinon, la propose à l'administrateur.
 * Respect de brvm.org : une requête à la fois, 10 s d'écart au moins (robots.txt : Crawl-delay 10).
 */

type Service = SupabaseClient<Database>;

const SGI_TYPE = "Sociétés de Gestion et d'Intermédiation (SGI)";
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 6 * 1024 * 1024;
const AI_TIMEOUT_MS = 55_000;
const MAX_ATTEMPTS = 3;
/** Durée maximale d'un passage (fonction limitée à 120 s) */
const TIME_BUDGET_MS = 110_000;

export interface TariffDecisionsResult {
  found: number;
  added: number;
  read: number;
  applied: number;
  toValidate: number;
  failed: number;
  aiAvailable: boolean;
  error?: string;
}

/** Enregistre la grille lue comme grille officielle de la SGI (grid_lines compris). */
export async function applyTariffProposal(db: Service, actorId: string, url: string, p: TariffProposal, userId: string | null, fallbackDate: string | null) {
  if (p.buyPct === null) throw new Error("Taux de courtage non lu : saisissez la grille à la main.");
  const decidedOn = p.decidedOn ?? fallbackDate;
  const { error } = await db.from("broker_tariffs").upsert({
    market_actor_id: actorId,
    buy_commission_pct: p.buyPct,
    sell_commission_pct: p.buyPct,
    min_commission: p.minCommission,
    tax_pct: 0,
    market_fees_included: false,
    source_label: decisionSourceLabel(p.decisionRef, decidedOn),
    source_url: url,
    effective_date: decidedOn,
    note: null,
    commission_is_max: p.isMax,
    commission_range: null,
    prices_excl_tax: p.exclTax,
    grid_lines: p.lines as unknown as NonNullable<Json>,
    source_kind: "decision_amf",
    decision_ref: p.decisionRef,
    updated_at: new Date().toISOString(),
    updated_by: userId,
  });
  if (error) throw new Error(`grille : ${error.message}`);
}

function reasonsToValidate(p: TariffProposal, ctx: { actorId: string | null; sameSgi: boolean; hasCurrent: boolean; currentEffectiveDate: string | null; publishedOn: string | null }) {
  const reasons: string[] = [];
  if (!ctx.actorId) reasons.push("SGI non reconnue dans la liste des SGI agréées");
  else if (!ctx.sameSgi) reasons.push("le nom lu dans le document ne correspond pas à la SGI du titre");
  if (p.buyPct === null) reasons.push("taux de courtage non lu");
  else if (p.buyPct < 0.05 || p.buyPct > 2.5) reasons.push(`courtage inhabituel (${p.buyPct} %)`);
  if (p.lines.length < 5) reasons.push("annexe incomplète");
  const date = p.decidedOn ?? ctx.publishedOn;
  if (!date) reasons.push("date de la décision illisible");
  else if (ctx.currentEffectiveDate && date < ctx.currentEffectiveDate) reasons.push("décision plus ancienne que la grille en place");
  else if (ctx.hasCurrent && !ctx.currentEffectiveDate) reasons.push("la grille en place n'a pas de date : comparez-les");
  return reasons.length ? `À vérifier : ${reasons.join(", ")}.` : "À vérifier avant publication.";
}

export async function syncTariffDecisions(db: Service): Promise<TariffDecisionsResult> {
  const started = Date.now();
  const aiAvailable = documentReaderAvailable();
  const result: TariffDecisionsResult = { found: 0, added: 0, read: 0, applied: 0, toValidate: 0, failed: 0, aiAvailable };
  const client = brvmClient();

  const { data: sgis, error: sgiError } = await db.from("market_actors").select("id, name").eq("is_active", true).eq("type_label", SGI_TYPE);
  if (sgiError) return { ...result, error: `SGI : ${sgiError.message}` };
  const actors = sgis ?? [];
  const nameOf = new Map(actors.map((a) => [a.id, a.name]));

  // 1-2. Nouvelles décisions publiées
  try {
    const { body } = await client.get(`${BRVM_ORIGIN}${BRVM_DECISIONS_PATH}`, "text/html", MAX_HTML_BYTES);
    const rows = parseTariffDecisions(body.toString("utf8"));
    result.found = rows.length;
    if (rows.length) {
      const { data: known } = await db.from("tariff_decisions").select("url").in("url", rows.map((r) => r.url));
      const knownUrls = new Set((known ?? []).map((k) => k.url));
      const fresh = rows.filter((r) => !knownUrls.has(r.url));
      if (fresh.length) {
        const { error } = await db.from("tariff_decisions").insert(
          fresh.map((r) => ({ url: r.url, title: r.title, published_on: r.publishedOn, market_actor_id: matchBroker(r.sgiName, actors)?.id ?? null, status: "nouvelle" })),
        );
        if (error) throw new Error(`décisions : ${error.message}`);
        result.added = fresh.length;
      }
    }
  } catch (e) {
    result.error = redactErrorMessage(e instanceof Error ? e.message : "lecture de brvm.org impossible");
  }

  // 3-4. Lecture des décisions en attente (y compris celles d'un passage précédent)
  const { data: pending } = await db
    .from("tariff_decisions")
    .select("url, title, published_on, market_actor_id, attempts")
    .in("status", ["nouvelle", "echec"])
    .lt("attempts", MAX_ATTEMPTS)
    .order("published_on", { ascending: false, nullsFirst: false })
    .limit(4);
  if (!pending?.length) return result;
  if (!aiAvailable) {
    await db
      .from("tariff_decisions")
      .update({ note: "IA non configurée : grille à saisir à la main dans Administration > Acteurs agréés." })
      .in("url", pending.map((d) => d.url))
      .eq("status", "nouvelle");
    return result;
  }

  for (const d of pending) {
    if (Date.now() - started + client.waitFor() + AI_TIMEOUT_MS + 12_000 > TIME_BUDGET_MS) break;
    if (!d.url.startsWith(BRVM_FILES_PREFIX)) continue;
    try {
      const { body } = await client.get(d.url, "application/pdf", MAX_PDF_BYTES);
      if (body.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("le fichier publié n'est pas un PDF");
      const { data } = await extractFromDocuments({
        documents: [{ data: body.toString("base64"), mediaType: "application/pdf" }],
        instructions: TARIFF_DECISION_INSTRUCTIONS,
        schema: tariffDecisionSchema,
        maxTokens: 8000,
        timeoutMs: AI_TIMEOUT_MS,
        maxRetries: 0,
      });
      result.read += 1;
      const proposal = interpretTariffDecision(data);
      if (!proposal) {
        await db
          .from("tariff_decisions")
          .update({ status: "ignoree", attempts: d.attempts + 1, note: "Le document ne contient pas de grille de SGI lisible." })
          .eq("url", d.url);
        continue;
      }
      const docActor = proposal.sgiName ? matchBroker(proposal.sgiName, actors) : null;
      const actorId = d.market_actor_id ?? docActor?.id ?? null;
      const sameSgi = Boolean(actorId) && (!docActor || docActor.id === actorId);
      const { data: current } = actorId ? await db.from("broker_tariffs").select("effective_date").eq("market_actor_id", actorId).maybeSingle() : { data: null };
      const ctx = { actorId, sameSgi, hasCurrent: Boolean(current), currentEffectiveDate: current?.effective_date ?? null, publishedOn: d.published_on };
      const name = actorId ? nameOf.get(actorId) ?? proposal.sgiName ?? "une SGI" : proposal.sgiName ?? "une SGI";
      const base = { attempts: d.attempts + 1, market_actor_id: actorId, decided_on: proposal.decidedOn, proposal: proposal as unknown as Json };

      if (actorId && canAutoApply(proposal, ctx)) {
        await applyTariffProposal(db, actorId, d.url, proposal, null, d.published_on);
        await db.from("tariff_decisions").update({ ...base, status: "integree", note: "Grille lue par l'IA et appliquée automatiquement." }).eq("url", d.url);
        result.applied += 1;
        await alertAdmins(
          db,
          `Nouvelle grille tarifaire : ${name}`,
          `La décision « ${d.title} » publiée par la BRVM a été lue et appliquée (${proposal.lines.length} lignes, courtage ${proposal.buyPct} %${proposal.isMax ? " maximum" : ""}). Vous pouvez la vérifier dans Administration > Acteurs agréés.`,
          undefined,
          { link: "/admin/acteurs", tag: "grille-sgi" },
        );
      } else {
        await db.from("tariff_decisions").update({ ...base, status: "a_valider", note: reasonsToValidate(proposal, ctx) }).eq("url", d.url);
        result.toValidate += 1;
        await alertAdmins(
          db,
          `Grille tarifaire à valider : ${name}`,
          `La décision « ${d.title} » publiée par la BRVM a été lue mais demande votre vérification avant publication (Administration > Acteurs agréés).`,
          undefined,
          { link: "/admin/acteurs", tag: "grille-sgi" },
        );
      }
    } catch (e) {
      result.failed += 1;
      const attempts = d.attempts + 1;
      await db
        .from("tariff_decisions")
        .update({
          status: "echec",
          attempts,
          note: `${attempts >= MAX_ATTEMPTS ? "Abandon après 3 essais" : `Essai ${attempts} sur ${MAX_ATTEMPTS}`} : ${redactErrorMessage(e instanceof Error ? e.message : "erreur inconnue").slice(0, 220)}`,
        })
        .eq("url", d.url);
    }
  }
  return result;
}
