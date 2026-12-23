import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate, todayISO } from "@/lib/format";
import { BOC_FILE_RE, BOC_LISTING_URL, bocVersion, parseBocListing, type BocListingEntry } from "@/lib/market/boc/listing";
import { BocFormatError, parseBoc, validateBoc } from "@/lib/market/boc/parse";
import { extractBocPdf } from "@/lib/market/boc/pdf";
import { countryFromSymbol, displayNameFromBoc, sectorFromCode, slugify } from "@/lib/market/boc/reference";
import type { BocData } from "@/lib/market/boc/types";
import { isProvisionalSource } from "@/lib/market/session-source";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database, Json } from "@/lib/supabase/database.types";
import { deliverPush } from "@/server/push";
import { importBocBonds, readBocBonds, syncBondsPage, type BondsRead } from "./bonds";
import { importBocFunds, readBocFunds, type FundsRead } from "./funds";
import { insertInChunks, subscriptionsOf } from "./notifications";
import { importProvisionalSession } from "./provisional-session";

type Service = SupabaseClient<Database>;
type Trigger = "planifie" | "administrateur";
type Outcome = "importe" | "a_jour" | "en_attente" | "erreur" | "format_inconnu" | "desactive";

const USER_AGENT = "BRVM-PILOT/1.0 (application educative ; lecture du BOC public)";
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
/** Bulletins rattrapés au plus par passage. */
const MAX_IMPORTS_PER_RUN = 3;
/**
 * Délais : brvm.org répond lentement (parfois moins de 60 Ko/s) et un bulletin pèse de 1 à 4 Mo.
 * Les fonctions Vercel du projet peuvent durer 300 s : un nouveau téléchargement n'est commencé
 * que s'il peut se terminer dans ce temps ; les bulletins restants sont pris au passage suivant.
 */
const LISTING_TIMEOUT_MS = 45_000;
/** brvm.org demande 10 s entre deux requêtes (robots.txt : Crawl-delay: 10). */
const CRAWL_DELAY_MS = 10_000;
const PDF_TIMEOUT_MS = 150_000;
const RUN_BUDGET_MS = 280_000;
/** Quatre pages « Journée de cotation » à 10 s d'intervalle, avec marge. */
const PROVISIONAL_BUDGET_MS = 100_000;
/** Fenêtre de rattrapage : bulletins des 30 derniers jours seulement. */
const BACKFILL_DAYS = 30;
/** Page « Cours obligations » de brvm.org : relue au plus toutes les 2 heures (une fois par passage planifié). */
const BOND_PAGE_INTERVAL_MS = 2 * 3600_000;
const BOND_PAGE_BUDGET_MS = 70_000;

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

/** Contrôle d'un fichier avant lecture : taille raisonnable et en-tête PDF. */
export function checkPdfBytes(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_PDF_BYTES) throw new BocFormatError("Bulletin trop volumineux (20 Mo au maximum).");
  if (bytes.byteLength < 1024 || String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new BocFormatError("Le fichier n'est pas un PDF.");
}

async function downloadPdf(entry: BocListingEntry): Promise<Uint8Array> {
  if (!BOC_FILE_RE.test(entry.url)) throw new BocFormatError(`Adresse de bulletin inattendue : ${entry.url}`);
  let res: Response;
  try {
    res = await fetchWithTimeout(entry.url, PDF_TIMEOUT_MS);
    if (!res.ok) throw new Error(`Téléchargement du bulletin refusé (HTTP ${res.status}).`);
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_PDF_BYTES) throw new BocFormatError("Bulletin trop volumineux (20 Mo au maximum).");
    // Lecture par morceaux : on s'arrête dès que la taille maximale est dépassée
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Réponse vide du site de la BRVM.");
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PDF_BYTES) {
        await reader.cancel();
        throw new BocFormatError("Bulletin trop volumineux (20 Mo au maximum).");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
    checkPdfBytes(bytes);
    return bytes;
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error(
        `Téléchargement trop lent depuis brvm.org (plus de ${PDF_TIMEOUT_MS / 1000} s). Nouvel essai au prochain passage ; vous pouvez aussi envoyer le PDF vous-même.`,
      );
    }
    throw error;
  }
}

type BocRead = { boc: BocData; bonds: BondsRead; funds: FundsRead };

/**
 * Lecture du texte d'un bulletin PDF : actions et indices, puis obligations et OPCVM
 * (lectures séparées, non bloquantes pour les actions).
 */
async function readBoc(bytes: Uint8Array): Promise<BocRead> {
  const { pages, fundPages, fundError } = await extractBocPdf(bytes);
  const boc = parseBoc(pages);
  return { boc, bonds: readBocBonds(pages, boc.market), funds: readBocFunds(fundPages, boc.sessionDate, fundError) };
}

/**
 * Contrôles d'un bulletin lu, puis enregistrement (cours, indices, synthèse de séance), puis
 * obligations et OPCVM. Une anomalie dans ces deux parties n'empêche pas l'import des actions :
 * elle est notée dans le journal et la séance reste à compléter.
 */
async function saveBoc(db: Service, read: BocRead, sourceUrl: string, expectedDate?: string) {
  const { boc } = read;
  const problems = validateBoc(boc, expectedDate);
  if (problems.length) throw new BocFormatError(problems.join(" "));
  const payload = toImportPayload(boc, sourceUrl);
  const { data, error } = await db.rpc("import_boc_session", {
    p_session: payload.session as Json,
    p_quotes: payload.quotes as Json,
    p_indices: payload.indices as Json,
    // Données réelles : les cours fictifs de démonstration sont supprimés au premier import
    p_purge_demo: true,
  });
  if (error) throw new Error(`Enregistrement impossible : ${error.message}`);
  const r = data as { prices?: number; created_securities?: number; purged_demo?: boolean } | null;
  const bonds = await importBocBonds(db, boc.sessionDate!, read.bonds);
  const funds = await importBocFunds(db, boc.sessionDate!, read.funds);
  const summary =
    `Séance du ${formatDate(boc.sessionDate!)} : ${r?.prices ?? 0} cours, ${payload.indices.length} indices` +
    (r?.created_securities ? `, ${r.created_securities} nouvelle(s) société(s)` : "") +
    (r?.purged_demo ? ". Données de démonstration supprimées." : ".") +
    bonds.note +
    funds.note;
  return { sessionDate: boc.sessionDate!, summary, bonds, funds };
}

/** Obligations illisibles dans un bulletin importé : une alerte par jour aux administrateurs. */
async function alertBondsProblem(db: Service, sessionDate: string, today: string) {
  await alertAdmins(
    db,
    `Obligations du BOC du ${formatDate(sessionDate)} non importées`,
    "Les cours des actions ont été importés, mais pas ceux des obligations (présentation du bulletin modifiée ?). Détail dans Admin > Sources.",
    today,
  );
}

/** Valeurs liquidatives des OPCVM illisibles dans un bulletin importé : une alerte par jour. */
async function alertFundsProblem(db: Service, sessionDate: string, today: string) {
  await alertAdmins(
    db,
    `OPCVM du BOC du ${formatDate(sessionDate)} non importés`,
    "Les cours des actions ont été importés, mais pas les valeurs liquidatives des OPCVM (présentation du bulletin modifiée ?). Détail dans Admin > Sources.",
    today,
  );
}

/**
 * Version d'un bulletin déjà importé. Un PDF envoyé par l'administrateur (source : page des
 * bulletins) compte comme la version 1 : une version corrigée (« _2 ») publiée ensuite le remplace.
 */
function importedVersion(sourceUrl: string | null | undefined) {
  return sourceUrl === BOC_LISTING_URL ? 1 : bocVersion(sourceUrl);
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
export async function alertAdmins(db: Service, title: string, body: string, today = todayISO(), opts: { link?: string; tag?: string } = {}) {
  const link = opts.link ?? "/admin/sources";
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
  await insertInChunks(db, ids.map((user_id) => ({ user_id, kind: "systeme" as const, title, body, link })));
  try {
    const targets = await subscriptionsOf(db, ids);
    if (targets.length) await deliverPush(targets, { title, body, url: link, tag: opts.tag ?? "alerte-boc" });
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
  const started = Date.now();
  if (process.env.MARKET_DATA_PROVIDER !== "boc") {
    return { outcome: "desactive", imported: [], message: "Import du BOC désactivé (MARKET_DATA_PROVIDER différent de « boc »)." };
  }

  // 1. Liste publique des bulletins
  let entries: BocListingEntry[];
  try {
    const res = await fetchWithTimeout(BOC_LISTING_URL, LISTING_TIMEOUT_MS);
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
  //    par la BRVM dans une version plus récente (fichier « _2 ») que celle importée,
  //    ou dont seuls les cours provisoires de brvm.org sont en base
  const recent = entries.filter((e) => businessDaysBetween(e.date, today) <= BACKFILL_DAYS && e.date <= today);
  const { data: done } = await db.from("market_sessions").select("session_date, source_url").in("session_date", recent.map((e) => e.date));
  const doneSources = new Map((done ?? []).map((d) => [d.session_date, d.source_url]));
  const isNewer = (e: BocListingEntry) => {
    const done = importedVersion(doneSources.get(e.date));
    return doneSources.has(e.date) && done > 0 && bocVersion(e.url) > done;
  };
  const provisional = (e: BocListingEntry) => isProvisionalSource(doneSources.get(e.date));
  const pending = recent.filter((e) => !doneSources.has(e.date) || provisional(e) || isNewer(e)).slice(0, opts.maxImports ?? MAX_IMPORTS_PER_RUN);
  const expected = expectedSession(now);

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
    const outcome: Outcome = latest >= expected ? "a_jour" : "en_attente";
    const message =
      outcome === "a_jour"
        ? `Déjà à jour (séance du ${formatDate(latest)}).`
        : `BOC de la séance du ${formatDate(expected)} pas encore publié (dernier publié : ${formatDate(latest)}). Nouvel essai au prochain passage.`;
    await logRun(db, trigger, outcome, message, latest);
    let result: BocImportResult = { outcome, imported: [], message };
    if (outcome === "en_attente") {
      const prov = await tryProvisional(db, trigger, now, expected);
      if (prov) result = prov;
    }
    await maintainBonds(db, trigger, started, today, entries);
    return result;
  }

  // 3. Téléchargement, lecture, contrôles, enregistrement
  const imported: string[] = [];
  for (const entry of pending) {
    // Pas assez de temps pour un téléchargement complet : la suite au prochain passage
    if (imported.length && Date.now() - started > RUN_BUDGET_MS - PDF_TIMEOUT_MS - CRAWL_DELAY_MS) break;
    await new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS));
    try {
      const note = provisional(entry) ? "Remplace les cours provisoires — " : isNewer(entry) ? "Version corrigée publiée par la BRVM — " : "";
      const bytes = await downloadPdf(entry);
      const { summary, bonds, funds } = await saveBoc(db, await readBoc(bytes), entry.url, entry.date);
      imported.push(entry.date);
      await logRun(db, trigger, "importe", `${note}${summary}`, entry.date);
      if (!bonds.ok) await alertBondsProblem(db, entry.date, today);
      if (!funds.ok) await alertFundsProblem(db, entry.date, today);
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
  // Bulletin de la séance attendue toujours absent : cours provisoires de brvm.org, s'il reste le temps
  if (!imported.includes(expected) && Date.now() - started < RUN_BUDGET_MS - PROVISIONAL_BUDGET_MS) {
    const prov = await tryProvisional(db, trigger, now, expected);
    if (prov?.imported.length) imported.push(...prov.imported);
  }
  await maintainBonds(db, trigger, started, today, entries);
  return { outcome: "importe", imported, message: `Séance(s) importée(s) : ${imported.map(formatDate).join(", ")}.` };
}

/**
 * Obligations et OPCVM d'une séance déjà importée, relus dans son bulletin. Par défaut, chaque
 * partie dont l'état n'est pas « ok » est importée ; `needed` restreint ce choix. Renvoie null
 * quand rien n'était à compléter ; `ok` vaut vrai si au moins une partie a été enregistrée.
 */
async function completeSession(
  db: Service,
  date: string,
  read: BocRead,
  status: { bond_status: string | null; fund_status: string | null },
  needed: (status: string | null) => boolean = (s) => s !== "ok",
) {
  const bonds = needed(status.bond_status) ? await importBocBonds(db, date, read.bonds) : null;
  const funds = needed(status.fund_status) ? await importBocFunds(db, date, read.funds) : null;
  if (!bonds && !funds) return null;
  return { ok: Boolean(bonds?.ok || funds?.ok), note: (bonds?.note ?? "") + (funds?.note ?? ""), bonds, funds };
}

/**
 * Entretien des obligations et des OPCVM en fin de passage, s'il reste le temps (10 s entre deux requêtes) :
 * 1. obligations et OPCVM du dernier bulletin importé quand ils n'ont pas encore été lus (bulletin
 *    importé avant leur prise en charge) : le PDF est relu une seule fois ;
 * 2. page « Cours obligations » de brvm.org (au plus toutes les 2 heures) : noms complets, dates
 *    d'émission, derniers coupons payés, cours d'une séance dont le bulletin n'est pas encore publié,
 *    obligations tout juste cotées.
 * Une erreur ici est journalisée sans changer le résultat de l'import des actions.
 */
async function maintainBonds(db: Service, trigger: Trigger, started: number, today: string, entries: BocListingEntry[]) {
  const pause = () => new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS));
  // 1. Rattrapage du dernier bulletin
  if (Date.now() - started < RUN_BUDGET_MS - PDF_TIMEOUT_MS - CRAWL_DELAY_MS) {
    const { data: sessions } = await db
      .from("market_sessions")
      .select("session_date, source_url, bond_status, fund_status")
      .order("session_date", { ascending: false })
      .limit(5);
    const last = (sessions ?? []).find((s) => !isProvisionalSource(s.source_url));
    // PDF de la séance : lien enregistré, ou (bulletin envoyé par un administrateur) celui de la liste de brvm.org
    const pdfUrl = last?.source_url && BOC_FILE_RE.test(last.source_url) ? last.source_url : entries.find((e) => e.date === last?.session_date)?.url;
    if (last && (last.bond_status === null || last.fund_status === null) && pdfUrl) {
      await pause();
      try {
        const read = await readBoc(await downloadPdf({ date: last.session_date, url: pdfUrl, title: "" }));
        if (read.boc.sessionDate !== last.session_date) throw new BocFormatError("date du bulletin différente de la séance enregistrée.");
        // Une partie en erreur n'est pas relue à chaque passage : seulement celle jamais lue
        const done = await completeSession(db, last.session_date, read, {
          bond_status: last.bond_status ?? "a_lire",
          fund_status: last.fund_status ?? "a_lire",
        }, (status) => status === "a_lire");
        if (done) {
          await logRun(db, trigger, done.ok ? "importe" : "format_inconnu", `Rattrapage de la séance du ${formatDate(last.session_date)} :${done.note}`, last.session_date);
          if (done.bonds && !done.bonds.ok) await alertBondsProblem(db, last.session_date, today);
          if (done.funds && !done.funds.ok) await alertFundsProblem(db, last.session_date, today);
        }
      } catch (error) {
        const message = `Rattrapage de la séance du ${formatDate(last.session_date)} (obligations, OPCVM) : ${error instanceof Error ? redactErrorMessage(error.message) : "erreur inconnue"}`;
        await logRun(db, trigger, "erreur", message, last.session_date);
      }
    }
  }
  // 2. Page « Cours obligations » de brvm.org
  if (Date.now() - started >= RUN_BUDGET_MS - BOND_PAGE_BUDGET_MS) return;
  const [{ data: source }, { count }] = await Promise.all([
    db.from("data_sources").select("is_enabled, last_sync_at").eq("code", "brvm_obligations").maybeSingle(),
    db.from("bonds").select("id", { count: "exact", head: true }).neq("status", "annoncee"),
  ]);
  // Liste de départ : toujours celle du bulletin (la page compte aussi des titres échus)
  if (!source?.is_enabled || !count) return;
  if (source.last_sync_at && Date.now() - new Date(source.last_sync_at).getTime() < BOND_PAGE_INTERVAL_MS) return;
  await pause();
  const sync = await syncBondsPage(db, fetchPageText);
  if (sync.outcome !== "en_attente") await logRun(db, trigger, sync.outcome, sync.message);
}

/** Lecture d'une page HTML de brvm.org (2 Mo au plus). */
async function fetchPageText(url: string) {
  const res = await fetchWithTimeout(url, LISTING_TIMEOUT_MS);
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${new URL(url).pathname}`);
  const text = await res.text();
  if (text.length > 2_000_000) throw new Error("Page trop volumineuse.");
  return text;
}

/**
 * Cours provisoires de la séance attendue (pages « Journée de cotation » de brvm.org) quand son
 * bulletin n'est pas encore publié. Renvoie un résultat seulement si des cours ont été enregistrés.
 */
async function tryProvisional(db: Service, trigger: Trigger, now: Date, expected: string): Promise<BocImportResult | null> {
  try {
    const prov = await importProvisionalSession(db, {
      now,
      expected,
      fetchText: fetchPageText,
      pause: () => new Promise((resolve) => setTimeout(resolve, CRAWL_DELAY_MS)),
    });
    // « Déjà en base » et « séance en cours » ne méritent pas une ligne de journal
    if (prov.outcome !== "a_jour" && !prov.message.startsWith("Séance en cours")) {
      await logRun(db, trigger, prov.outcome, redactErrorMessage(prov.message, 1500), prov.sessionDate ?? expected);
    }
    if (prov.outcome !== "importe" || !prov.sessionDate) return null;
    return { outcome: "importe", imported: [prov.sessionDate], message: prov.message };
  } catch (error) {
    await logRun(db, trigger, "erreur", `Cours provisoires : ${error instanceof Error ? redactErrorMessage(error.message) : "erreur inconnue"}`, expected);
    return null;
  }
}

/**
 * Import d'un bulletin envoyé par un administrateur (PDF officiel téléchargé par ses soins),
 * quand l'import automatique n'a encore rien trouvé sur brvm.org.
 * Mêmes contrôles que l'import automatique ; la date est celle écrite dans le bulletin.
 * Une séance déjà importée n'est pas remplacée.
 */
export async function importUploadedBoc(db: Service, bytes: Uint8Array, opts: { now?: Date; fileName?: string } = {}): Promise<BocImportResult> {
  const now = opts.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const label = `Fichier envoyé${opts.fileName ? ` (${opts.fileName.slice(0, 80)})` : ""}`;
  if (process.env.MARKET_DATA_PROVIDER !== "boc") {
    return { outcome: "desactive", imported: [], message: "Import du BOC désactivé (MARKET_DATA_PROVIDER différent de « boc »)." };
  }
  try {
    checkPdfBytes(bytes);
    const read = await readBoc(bytes);
    const boc = read.boc;
    const date = boc.sessionDate;
    if (!date) throw new BocFormatError("Date de séance introuvable : ce fichier n'est pas un Bulletin Officiel de la Cote de la BRVM.");
    if (date > today) throw new BocFormatError(`Date de séance (${formatDate(date)}) postérieure à aujourd'hui.`);
    const { data: existing } = await db
      .from("market_sessions")
      .select("session_date, source_url, bond_status, fund_status")
      .eq("session_date", date)
      .maybeSingle();
    // Des cours provisoires (pages de brvm.org) sont remplacés par le bulletin ; une séance du BOC, jamais
    if (existing && !isProvisionalSource(existing.source_url)) {
      // Seules les obligations et les OPCVM manquants de cette séance sont alors complétés
      const done = await completeSession(db, date, read, existing);
      if (done) {
        const message = done.ok
          ? `La séance du ${formatDate(date)} était déjà importée ; données ajoutées :${done.note}`
          : `La séance du ${formatDate(date)} est déjà importée.${done.note}`;
        await logRun(db, "administrateur", done.ok ? "importe" : "format_inconnu", `${label} : ${message}`, date);
        return { outcome: done.ok ? "importe" : "format_inconnu", imported: done.ok ? [date] : [], message };
      }
      const message = `La séance du ${formatDate(date)} est déjà importée : rien n'a été modifié.`;
      await logRun(db, "administrateur", "a_jour", `${label} : ${message}`, date);
      return { outcome: "a_jour", imported: [], message };
    }
    const { summary } = await saveBoc(db, read, BOC_LISTING_URL, date);
    await logRun(db, "administrateur", "importe", `${label} — ${existing ? "Remplace les cours provisoires — " : ""}${summary}`, date);
    return { outcome: "importe", imported: [date], message: `Bulletin importé. ${summary}` };
  } catch (error) {
    const formatProblem = error instanceof BocFormatError;
    const detail = error instanceof Error ? redactErrorMessage(error.message, 1500) : "erreur inconnue";
    // L'administrateur voit l'erreur tout de suite : pas d'alerte, et l'état de l'import automatique ne change pas
    await logRun(db, "administrateur", formatProblem ? "format_inconnu" : "erreur", `${label} : ${detail}`);
    return {
      outcome: formatProblem ? "format_inconnu" : "erreur",
      imported: [],
      message: formatProblem ? `Bulletin refusé, aucune donnée modifiée : ${detail}` : detail,
    };
  }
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
