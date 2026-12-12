import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate, todayISO } from "@/lib/format";
import { BOC_FILE_RE, BOC_LISTING_URL, bocVersion, parseBocListing, type BocListingEntry } from "@/lib/market/boc/listing";
import { BocFormatError, parseBoc, validateBoc } from "@/lib/market/boc/parse";
import { extractPdfPages } from "@/lib/market/boc/pdf";
import { countryFromSymbol, displayNameFromBoc, sectorFromCode, slugify } from "@/lib/market/boc/reference";
import type { BocData } from "@/lib/market/boc/types";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";
import { deliverPush } from "@/server/push";
import { insertInChunks } from "./notifications";
import { subscriptionsOf } from "./session-recap";

type Service = SupabaseClient<Database>;
type Trigger = "planifie" | "administrateur";
type Outcome = "importe" | "a_jour" | "en_attente" | "erreur" | "format_inconnu" | "desactive";

const USER_AGENT = "BRVM-PILOT/1.0 (application educative ; lecture du BOC public)";
const MAX_PDF_BYTES = 20 * 1024 * 1024;
/** Bulletins rattrapés au plus par passage (chaque bulletin prend quelques secondes). */
const MAX_IMPORTS_PER_RUN = 3;
/** Fenêtre de rattrapage : bulletins des 30 derniers jours seulement. */
const BACKFILL_DAYS = 30;

const INDEX_META: Record<string, { position: number; description: string }> = {
  BRVM_COMPOSITE: { position: 1, description: "Indice de l'ensemble des actions cotées à la BRVM." },
  BRVM_30: { position: 2, description: "Indice des 30 actions les plus liquides de la BRVM." },
  BRVM_PRESTIGE: { position: 3, description: "Indice des sociétés du compartiment Prestige de la BRVM." },
  BRVM_PRINCIPAL: { position: 4, description: "Indice des sociétés du compartiment Principal (base 100 au 2 janvier 2023)." },
  BRVM_COMPOSITE_TR: { position: 5, description: "BRVM Composite dividendes réinvestis (base 100 au 2 janvier 2025)." },
};

export interface BocImportResult {
  outcome: Outcome;
  imported: string[];
  message: string;
}

/** La séance du jour est clôturée vers 15 h (heure d'Abidjan, UTC) ; son BOC n'est pas attendu avant. */
export function expectedSession(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (now.getUTCHours() < 16) d.setUTCDate(d.getUTCDate() - 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function businessDaysBetween(from: string, to: string) {
  let n = 0;
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

async function fetchWithTimeout(url: string, ms: number) {
  return fetch(url, { headers: { "User-Agent": USER_AGENT }, cache: "no-store", signal: AbortSignal.timeout(ms), redirect: "error" });
}

async function downloadPdf(entry: BocListingEntry): Promise<Uint8Array> {
  if (!BOC_FILE_RE.test(entry.url)) throw new BocFormatError(`Adresse de bulletin inattendue : ${entry.url}`);
  const res = await fetchWithTimeout(entry.url, 30_000);
  if (!res.ok) throw new Error(`Téléchargement du bulletin refusé (HTTP ${res.status}).`);
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_PDF_BYTES) throw new Error("Bulletin trop volumineux.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_PDF_BYTES) throw new Error("Bulletin trop volumineux.");
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new BocFormatError("Le fichier téléchargé n'est pas un PDF.");
  return bytes;
}

/** Données envoyées à la fonction SQL import_boc_session (noms de colonnes de la base). */
export function toImportPayload(boc: BocData, sourceUrl: string) {
  const m = boc.market;
  return {
    session: {
      session_date: boc.sessionDate,
      boc_number: boc.number,
      source_url: sourceUrl,
      capitalisation: m.capitalisation,
      capitalisation_change_pct: m.capitalisationChangePct,
      volume: m.volume,
      traded_value: m.tradedValue,
      traded_count: m.tradedCount,
      up_count: m.upCount,
      down_count: m.downCount,
      flat_count: m.flatCount,
      bond_capitalisation: m.bondCapitalisation,
      bond_volume: m.bondVolume,
      bond_traded_value: m.bondTradedValue,
      market_per: m.per,
      market_net_yield: m.netYield,
      listed_count: m.listedCount,
      sgi_count: m.sgiCount,
    },
    quotes: boc.quotes.map((q) => {
      const companyName = displayNameFromBoc(q.name || q.symbol);
      return {
        symbol: q.symbol,
        company_name: companyName,
        slug: slugify(companyName) || q.symbol.toLowerCase(),
        sector: sectorFromCode(q.sectorCode),
        country: countryFromSymbol(q.symbol),
        open: q.open,
        // Titre suspendu ou non échangé : le cours de référence officiel sert de cours
        close: q.close ?? q.referencePrice,
        previous_close: q.previousClose,
        change_pct: q.changePct,
        volume: q.volume,
        traded_value: q.tradedValue,
        ytd_change_pct: q.ytdChangePct,
        reference_price: q.referencePrice,
        per: q.per,
        net_yield: q.netYield,
        last_dividend_net: q.lastDividendNet,
        last_dividend_date: q.lastDividendDate,
        suspended: q.suspended,
      };
    }),
    indices: boc.indices.map((i) => ({
      code: i.code,
      name: i.name,
      value: i.value,
      change_pct: i.changePct,
      ytd_change_pct: i.ytdChangePct,
      position: INDEX_META[i.code]?.position ?? (i.code.startsWith("BRVM_") ? 10 : 50),
      description: INDEX_META[i.code]?.description ?? "Indice sectoriel BRVM (base 100 au 2 janvier 2025).",
    })),
  };
}

async function logRun(db: Service, trigger: Trigger, outcome: Outcome, message: string, sessionDate: string | null = null) {
  await db.from("market_import_runs").insert({ trigger, outcome, message: message.slice(0, 2000), session_date: sessionDate });
  // Le journal garde les 300 dernières tentatives
  const { data: old } = await db.from("market_import_runs").select("id").order("ran_at", { ascending: false }).range(300, 400);
  if (old?.length) await db.from("market_import_runs").delete().in("id", old.map((r) => r.id));
}

async function setSourceError(db: Service, message: string) {
  await db.from("data_sources").update({ status: "erreur", last_error: redactErrorMessage(message, 500) }).eq("code", "boc_brvm");
}

/**
 * Alerte des administrateurs : notification dans l'application et sur leurs appareils.
 * Une seule alerte par titre et par jour (le titre contient la date ou le fichier concerné).
 */
export async function alertAdmins(db: Service, title: string, body: string, today = todayISO()) {
  const { data: admins } = await db.from("profiles").select("id").eq("role", "administrateur");
  if (!admins?.length) return 0;
  const { count } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("kind", "systeme")
    .eq("title", title)
    .gte("created_at", `${today}T00:00:00Z`);
  if (count) return 0;
  const ids = admins.map((a) => a.id);
  await insertInChunks(db, ids.map((user_id) => ({ user_id, kind: "systeme" as const, title, body, link: "/admin/sources" })));
  try {
    const targets = await subscriptionsOf(db, ids);
    if (targets.length) await deliverPush(targets, { title, body, url: "/admin/sources", tag: "alerte-boc" });
  } catch {
    // L'alerte dans l'application suffit si l'envoi sur les appareils échoue
  }
  return ids.length;
}

/**
 * Import du Bulletin Officiel de la Cote depuis la page publique de la BRVM.
 * Peut être appelé plusieurs fois par jour : un bulletin déjà importé n'est jamais retéléchargé.
 */
export async function importLatestBoc(
  db: Service,
  opts: { trigger?: Trigger; now?: Date; maxImports?: number } = {},
): Promise<BocImportResult> {
  const trigger = opts.trigger ?? "planifie";
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  if (process.env.MARKET_DATA_PROVIDER !== "boc") {
    return { outcome: "desactive", imported: [], message: "Import du BOC désactivé (MARKET_DATA_PROVIDER différent de « boc »)." };
  }

  // 1. Liste publique des bulletins
  let entries: BocListingEntry[];
  try {
    const res = await fetchWithTimeout(BOC_LISTING_URL, 20_000);
    if (!res.ok) throw new Error(`Page des bulletins indisponible (HTTP ${res.status}).`);
    entries = parseBocListing(await res.text());
  } catch (error) {
    const message = `Site de la BRVM injoignable : ${error instanceof Error ? redactErrorMessage(error.message) : "erreur inconnue"}`;
    await logRun(db, trigger, "erreur", message);
    await setSourceError(db, message);
    await alertIfRepeatedFailures(db, today);
    return { outcome: "erreur", imported: [], message };
  }
  if (!entries.length) {
    const message = "Aucun bulletin reconnu sur la page de la BRVM : la page a peut-être changé de présentation.";
    await logRun(db, trigger, "format_inconnu", message);
    await setSourceError(db, message);
    await alertAdmins(db, `Import du BOC : page de la BRVM non reconnue (${formatDate(today)})`, message, today);
    return { outcome: "format_inconnu", imported: [], message };
  }

  // 2. Bulletins récents pas encore importés (le plus récent d'abord), ou republiés
  //    par la BRVM dans une version plus récente (fichier « _2 ») que celle importée
  const recent = entries.filter((e) => businessDaysBetween(e.date, today) <= BACKFILL_DAYS && e.date <= today);
  const { data: done } = await db.from("market_sessions").select("session_date, source_url").in("session_date", recent.map((e) => e.date));
  const doneSources = new Map((done ?? []).map((d) => [d.session_date, d.source_url]));
  const isNewer = (e: BocListingEntry) => doneSources.has(e.date) && bocVersion(e.url) > bocVersion(doneSources.get(e.date)) && bocVersion(doneSources.get(e.date)) > 0;
  const pending = recent.filter((e) => !doneSources.has(e.date) || isNewer(e)).slice(0, opts.maxImports ?? MAX_IMPORTS_PER_RUN);

  if (!pending.length) {
    const latest = entries[0].date;
    const late = businessDaysBetween(latest, today);
    // Bulletin du jour pas encore publié : normal en fin d'après-midi, rien à signaler
    if (late >= 3) {
      await alertAdmins(
        db,
        `Aucun nouveau BOC depuis le ${formatDate(latest)}`,
        `Le dernier bulletin publié sur brvm.org date du ${formatDate(latest)} (${late} jours ouvrés). S'il ne s'agit pas de jours fériés, vérifiez le site de la BRVM.`,
        today,
      );
    }
    const expected = expectedSession(now);
    const outcome: Outcome = latest >= expected ? "a_jour" : "en_attente";
    const message =
      outcome === "a_jour"
        ? `Déjà à jour (séance du ${formatDate(latest)}).`
        : `BOC de la séance du ${formatDate(expected)} pas encore publié (dernier publié : ${formatDate(latest)}). Nouvel essai au prochain passage.`;
    await logRun(db, trigger, outcome, message, latest);
    return { outcome, imported: [], message };
  }

  // 3. Téléchargement, lecture, contrôles, enregistrement
  const imported: string[] = [];
  for (const entry of pending) {
    try {
      const bytes = await downloadPdf(entry);
      const boc = parseBoc(await extractPdfPages(bytes));
      const problems = validateBoc(boc, entry.date);
      if (problems.length) throw new BocFormatError(problems.join(" "));
      const payload = toImportPayload(boc, entry.url);
      const { data, error } = await db.rpc("import_boc_session", {
        p_session: payload.session as Json,
        p_quotes: payload.quotes as Json,
        p_indices: payload.indices as Json,
        // Données réelles : les cours fictifs de démonstration sont supprimés au premier import
        p_purge_demo: true,
      });
      if (error) throw new Error(`Enregistrement impossible : ${error.message}`);
      const r = data as { prices?: number; created_securities?: number; purged_demo?: boolean } | null;
      imported.push(entry.date);
      await logRun(
        db,
        trigger,
        "importe",
        `${isNewer(entry) ? "Version corrigée publiée par la BRVM — " : ""}Séance du ${formatDate(entry.date)} : ${r?.prices ?? 0} cours, ${payload.indices.length} indices` +
          (r?.created_securities ? `, ${r.created_securities} nouvelle(s) société(s)` : "") +
          (r?.purged_demo ? ". Données de démonstration supprimées." : "."),
        entry.date,
      );
    } catch (error) {
      const formatProblem = error instanceof BocFormatError;
      const message = `${entry.title} : ${error instanceof Error ? redactErrorMessage(error.message, 1500) : "erreur inconnue"}`;
      await logRun(db, trigger, formatProblem ? "format_inconnu" : "erreur", message, entry.date);
      await setSourceError(db, message);
      if (formatProblem) {
        await alertAdmins(
          db,
          `BOC du ${formatDate(entry.date)} : format non reconnu`,
          "Le bulletin n'a pas été importé : sa présentation semble avoir changé. Aucune donnée n'a été modifiée. Détail dans Admin > Sources.",
          today,
        );
      } else {
        await alertIfRepeatedFailures(db, today);
      }
      return { outcome: formatProblem ? "format_inconnu" : "erreur", imported, message };
    }
  }
  return { outcome: "importe", imported, message: `Séance(s) importée(s) : ${imported.map(formatDate).join(", ")}.` };
}

/** Une erreur réseau isolée est normale ; trois échecs de suite déclenchent une alerte. */
async function alertIfRepeatedFailures(db: Service, today: string) {
  const { data } = await db.from("market_import_runs").select("outcome").order("ran_at", { ascending: false }).limit(3);
  if (data?.length === 3 && data.every((r) => r.outcome === "erreur")) {
    await alertAdmins(
      db,
      `Import du BOC en échec (${formatDate(today)})`,
      "Les trois dernières tentatives ont échoué (site de la BRVM injoignable ou téléchargement refusé). Une nouvelle tentative aura lieu au prochain passage.",
      today,
    );
  }
}
