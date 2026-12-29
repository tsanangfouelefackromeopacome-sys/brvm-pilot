import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AMF_API, parseAmfActors, parseAmfPublications, type AmfPublication } from "@/lib/news/official/amf";
import {
  BRVM_COMPANIES_PATH,
  BRVM_COMPANY_PAGES,
  BRVM_CRAWL_DELAY_MS,
  BRVM_LISTS,
  BRVM_ORIGIN,
  brvmSummary,
  classifyBrvm,
  parseBrvmCompanies,
  parseBrvmMediaNews,
  parseBrvmTable,
  type BrvmAnnouncement,
  type BrvmListKind,
} from "@/lib/news/official/brvm";
import { matchCompany, type CompanyRef } from "@/lib/news/official/companies";
import { perShareFactorSince, type SplitEvent } from "@/lib/finance/splits";
import { redactErrorMessage } from "@/lib/security/redact";
import type { Database } from "@/lib/supabase/database.types";
import { deliverPush } from "@/server/push";
import { linkBondNews } from "./bonds";
import { linkFundNews } from "./funds";
import { insertInChunks, recipients, subscriptionsOf } from "./notifications";

type Service = SupabaseClient<Database>;
type NewsInsert = Database["public"]["Tables"]["news_articles"]["Insert"];

const USER_AGENT = "BRVM-PILOT/1.0 (application educative ; lecture des publications officielles)";
const MAX_HTML_BYTES = 3 * 1024 * 1024;
const MAX_JSON_BYTES = 4 * 1024 * 1024;
/** Une tâche planifiée dispose de 60 s : on s'arrête avant pour enregistrer le bilan. */
const TIME_BUDGET_MS = 45_000;
/** Seules les publications récentes déclenchent une notification (pas le rattrapage initial). */
const NOTIFY_WITHIN_DAYS = 3;

const BRVM_SOURCE = "brvm_publications";
const AMF_SOURCE = "amf_umoa";

/**
 * Pages de brvm.org lues à tour de rôle (une par passage, en plus des communiqués
 * lus à chaque passage) : sur une journée, chaque rubrique est lue au moins deux fois.
 */
const ROTATION: ({ list: BrvmListKind } | { companies: number })[] = [
  { list: "avis_brvm" },
  { list: "convocation_ag" },
  { list: "actualite_brvm" },
  { list: "franchissement_seuil" },
  { companies: 0 },
  { list: "projet_resolution" },
  { list: "changement_dirigeants" },
  { companies: 1 },
  { list: "notation" },
  { companies: 2 },
  { companies: 3 },
  { companies: 4 },
];

class SourceError extends Error {}

async function readLimited(res: Response, max: number) {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new SourceError("Réponse trop volumineuse.");
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

async function get(url: string, accept: string, max: number) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: accept },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new SourceError(`${new URL(url).hostname} a répondu HTTP ${res.status}.`);
  return readLimited(res, max);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** brvm.org : une page à la fois, 10 s d'écart au moins entre deux pages (robots.txt). */
function brvmClient() {
  let last = 0;
  return async (path: string) => {
    const wait = last + BRVM_CRAWL_DELAY_MS - Date.now();
    if (last && wait > 0) await sleep(wait);
    try {
      return await get(`${BRVM_ORIGIN}${path}`, "text/html", MAX_HTML_BYTES);
    } finally {
      last = Date.now();
    }
  };
}

async function loadCompanies(db: Service): Promise<CompanyRef[]> {
  const { data, error } = await db.from("companies").select("id, name, securities(symbol)");
  if (error) throw new Error(`sociétés : ${error.message}`);
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, symbols: (c.securities ?? []).map((s) => s.symbol) }));
}

async function sourceId(db: Service, code: string) {
  const { data } = await db.from("data_sources").select("id, is_enabled").eq("code", code).maybeSingle();
  return data;
}

async function finish(db: Service, code: string, error: string | null) {
  await db
    .from("data_sources")
    .update({ status: error ? "erreur" : "ok", last_error: error, ...(error ? {} : { last_sync_at: new Date().toISOString() }) })
    .eq("code", code);
}

function errorText(e: unknown) {
  if (e instanceof SourceError) return e.message;
  if (e instanceof Error) return e.name === "TimeoutError" ? "Le site n'a pas répondu à temps." : redactErrorMessage(e.message);
  return "Erreur inconnue";
}

/** Enregistre les nouvelles actualités (déjà connues : ignorées). Renvoie celles réellement ajoutées. */
async function insertNews(db: Service, rows: NewsInsert[]) {
  if (!rows.length) return [] as NewsInsert[];
  const urls = rows.map((r) => r.original_url!).filter(Boolean);
  const known = new Set<string>();
  for (let i = 0; i < urls.length; i += 100) {
    const { data, error } = await db.from("news_articles").select("original_url").in("original_url", urls.slice(i, i + 100));
    if (error) throw new Error(`actualités : ${error.message}`);
    for (const r of data ?? []) if (r.original_url) known.add(r.original_url);
  }
  const fresh = rows.filter((r, i) => r.original_url && !known.has(r.original_url) && rows.findIndex((x) => x.original_url === r.original_url) === i);
  for (let i = 0; i < fresh.length; i += 200) {
    const { error } = await db.from("news_articles").upsert(fresh.slice(i, i + 200), { onConflict: "original_url", ignoreDuplicates: true });
    if (error) throw new Error(`actualités : ${error.message}`);
  }
  return fresh;
}

function brvmRows(items: BrvmAnnouncement[], companies: CompanyRef[], dataSourceId: string) {
  return items.map((a) => {
    const company = a.kind === "actualite_brvm" || a.kind === "avis_brvm" ? null : matchCompany(a.issuer, companies);
    const { category, publicationType } = classifyBrvm(a.kind, a.title);
    const news: NewsInsert = {
      category,
      title: a.title,
      source_name: "BRVM (brvm.org)",
      original_url: a.url,
      document_url: a.url.endsWith(".pdf") ? a.url : null,
      summary: brvmSummary(a),
      issuer: a.issuer,
      company_id: company?.id ?? null,
      doc_type: a.kind,
      published_at: `${a.date}T12:00:00Z`,
      status: "publie",
      is_demo: false,
      data_source_id: dataSourceId,
    };
    return { news, company, publicationType, announcement: a };
  });
}

async function savePublications(db: Service, rows: ReturnType<typeof brvmRows>) {
  const pubs = rows
    .filter((r) => r.company)
    .map((r) => ({
      company_id: r.company!.id,
      title: r.announcement.title.slice(0, 200),
      publication_type: r.publicationType,
      published_on: r.announcement.date,
      url: r.announcement.url,
      is_demo: false,
    }));
  if (!pubs.length) return;
  const { error } = await db.from("company_publications").upsert(pubs, { onConflict: "url", ignoreDuplicates: true });
  if (error) throw new Error(`publications : ${error.message}`);
}

/** Prévient les membres qui détiennent ou suivent la société (préférence « actualités »). */
export async function notifyFollowers(db: Service, fresh: NewsInsert[], companies: CompanyRef[]) {
  const since = new Date(Date.now() - NOTIFY_WITHIN_DAYS * 86_400_000).toISOString().slice(0, 10);
  const recent = fresh.filter((n) => n.company_id && n.published_at.slice(0, 10) >= since);
  if (!recent.length) return 0;
  const allowed = new Set(await recipients(db, "actualites"));
  const perUser = new Map<string, string[]>();
  let sent = 0;
  for (const n of recent) {
    const company = companies.find((c) => c.id === n.company_id);
    if (!company) continue;
    const { data: secs } = await db.from("securities").select("id").eq("company_id", company.id);
    const secIds = (secs ?? []).map((s) => s.id);
    if (!secIds.length) continue;
    const [{ data: tx }, { data: watch }, { data: splitRows }] = await Promise.all([
      db.from("transactions").select("user_id, security_id, side, quantity, trade_date").in("security_id", secIds),
      db.from("watchlist_items").select("watchlists(user_id)").in("security_id", secIds),
      db.from("stock_splits").select("security_id, split_date, new_shares, old_shares").in("security_id", secIds),
    ]);
    // Détenteurs actuels : une opération saisie avant un fractionnement est convertie en actions actuelles
    const splitsOf = (id: string): SplitEvent[] =>
      (splitRows ?? []).filter((s) => s.security_id === id).map((s) => ({ date: s.split_date, newShares: s.new_shares, oldShares: s.old_shares }));
    const held = new Map<string, number>();
    for (const t of tx ?? []) {
      const ratio = 1 / perShareFactorSince(splitsOf(t.security_id), t.trade_date);
      held.set(t.user_id, (held.get(t.user_id) ?? 0) + (t.side === "achat" ? 1 : -1) * t.quantity * ratio);
    }
    const users = new Set<string>([...held].filter(([, q]) => Math.round(q * 1e6) / 1e6 > 0).map(([u]) => u));
    for (const w of watch ?? []) if (w.watchlists?.user_id) users.add(w.watchlists.user_id);
    const targets = [...users].filter((u) => allowed.has(u));
    if (!targets.length) continue;
    const symbol = company.symbols[0];
    const title = `Nouvelle publication · ${company.name}`.slice(0, 160);
    await insertInChunks(
      db,
      targets.map((user_id) => ({
        user_id,
        kind: "actualite" as const,
        title,
        body: `${n.title} (${n.published_at.slice(0, 10).split("-").reverse().join("/")}). Document officiel publié sur le site de la BRVM.`.slice(0, 1000),
        link: symbol ? `/marche/${symbol}` : "/actualites",
      })),
    );
    sent += targets.length;
    for (const u of targets) perUser.set(u, [...(perUser.get(u) ?? []), company.name]);
  }
  // Une seule notification sur le téléphone par membre et par passage
  for (const [user, names] of perUser) {
    const unique = [...new Set(names)];
    await deliverPush(await subscriptionsOf(db, [user]), {
      title: "Nouvelle publication officielle",
      body: unique.length === 1 ? `${unique[0]} a publié un nouveau document sur le site de la BRVM.` : `${unique.slice(0, 3).join(", ")} ont publié de nouveaux documents.`,
      url: "/actualites?categorie=societes_cotees",
      tag: "publications-societes",
    }).catch(() => null);
  }
  return sent;
}

function amfRows(items: AmfPublication[], dataSourceId: string): NewsInsert[] {
  return items.map((p) => ({
    category: p.category,
    title: p.title,
    source_name: "AMF-UMOA (amf-umoa.org)",
    original_url: p.url,
    document_url: p.documentUrl,
    summary: p.summary,
    issuer: "AMF-UMOA",
    doc_type: p.kind,
    published_at: `${p.date}T12:00:00Z`,
    status: "publie",
    is_demo: false,
    data_source_id: dataSourceId,
  }));
}

export interface OfficialNewsResult {
  brvm: { pages: string[]; added: number; profiles: number; error?: string };
  amf: { added: number; actors: number; error?: string };
  notified: number;
  /** Actualités rattachées à une obligation pendant ce passage */
  bondLinks?: number;
  /** Actualités rattachées à un OPCVM (FCP, SICAV) pendant ce passage */
  fundLinks?: number;
}

/**
 * Un passage de collecte : communiqués de brvm.org + une rubrique à tour de rôle,
 * publications de l'AMF-UMOA, et (une fois par jour) la liste des acteurs agréés.
 * `passage` : numéro de la tâche planifiée (1 à 24) ; 0 = lancement manuel.
 */
export async function collectOfficialNews(db: Service, passage: number): Promise<OfficialNewsResult> {
  const started = Date.now();
  const result: OfficialNewsResult = { brvm: { pages: [], added: 0, profiles: 0 }, amf: { added: 0, actors: 0 }, notified: 0 };
  const companies = await loadCompanies(db);
  const fresh: NewsInsert[] = [];

  const brvmTask = (async () => {
    const src = await sourceId(db, BRVM_SOURCE);
    if (!src?.is_enabled) return;
    const fetchPage = brvmClient();
    const today = new Date().toISOString().slice(0, 10);
    const step = ROTATION[(Math.max(1, passage) - 1) % ROTATION.length];
    const lists: (BrvmListKind | { companies: number })[] = ["communique", "list" in step ? step.list : step];
    try {
      for (const item of lists) {
        if (Date.now() - started > TIME_BUDGET_MS - BRVM_CRAWL_DELAY_MS) break;
        if (typeof item === "string") {
          const list = BRVM_LISTS[item];
          const html = await fetchPage(list.path);
          const parsed = item === "actualite_brvm" ? parseBrvmMediaNews(html, today) : parseBrvmTable(html, item);
          result.brvm.pages.push(list.label);
          if (!parsed.length) throw new SourceError(`Page « ${list.label} » : aucune ligne lisible (mise en page modifiée ?).`);
          const rows = brvmRows(parsed, companies, src.id);
          const added = await insertNews(db, rows.map((r) => r.news));
          await savePublications(db, rows);
          result.brvm.added += added.length;
          fresh.push(...added);
        } else {
          const html = await fetchPage(`${BRVM_COMPANIES_PATH}${item.companies ? `?page=${item.companies}` : ""}`);
          const profiles = parseBrvmCompanies(html);
          result.brvm.pages.push(`Annuaire des sociétés cotées (page ${item.companies + 1}/${BRVM_COMPANY_PAGES})`);
          if (!profiles.length) throw new SourceError("Annuaire des sociétés cotées : aucune fiche lisible (mise en page modifiée ?).");
          for (const p of profiles) {
            const company = matchCompany(p.name, companies);
            if (!company) continue;
            const { error } = await db
              .from("companies")
              .update({
                head_office: p.address,
                phone: p.phone,
                email: p.email,
                brvm_url: p.pageUrl,
                ...(p.website ? { website: p.website } : {}),
                profile_synced_at: new Date().toISOString(),
              })
              .eq("id", company.id);
            if (!error) result.brvm.profiles++;
          }
        }
      }
      await finish(db, BRVM_SOURCE, null);
    } catch (e) {
      result.brvm.error = errorText(e);
      await finish(db, BRVM_SOURCE, result.brvm.error);
    }
  })();

  const amfTask = (async () => {
    const src = await sourceId(db, AMF_SOURCE);
    if (!src?.is_enabled) return;
    try {
      // Premier passage : tout l'historique (≈ 200 textes) ; ensuite les 30 dernières publications suffisent
      const { count } = await db.from("news_articles").select("id", { count: "exact", head: true }).eq("data_source_id", src.id);
      const size = count ? 30 : 300;
      const json = JSON.parse(await get(`${AMF_API}/actualite?page=0&size=${size}&langue=fr`, "application/json", MAX_JSON_BYTES));
      const pubs = parseAmfPublications(json);
      if (!pubs.length) throw new SourceError("AMF-UMOA : aucune publication lisible (format modifié ?).");
      const added = await insertNews(db, amfRows(pubs, src.id));
      result.amf.added = added.length;

      // Acteurs agréés : une fois par jour (premier passage), à la demande, ou tant que la liste est vide
      const { count: actorCount } = await db.from("market_actors").select("id", { count: "exact", head: true });
      if (passage <= 1 || !actorCount) {
        // Le site de l'AMF-UMOA échoue sur les gros paquets (certaines fiches contiennent des documents) :
        // lecture par 20, et par 5 quand un paquet de 20 est refusé (une fiche illisible est alors ignorée).
        const raw: unknown[] = [];
        const page = async (n: number, size: number) => {
          const chunk: unknown = JSON.parse(await get(`${AMF_API}/acteur?page=${n}&size=${size}`, "application/json", MAX_JSON_BYTES));
          return Array.isArray(chunk) ? chunk : [];
        };
        for (let n = 0; n < 25 && Date.now() - started < TIME_BUDGET_MS; n++) {
          if (n) await sleep(1_000);
          let chunk: unknown[];
          try {
            chunk = await page(n, 20);
          } catch (e) {
            if (!(e instanceof SourceError)) throw e;
            chunk = [];
            for (let k = 0; k < 4; k++) {
              await sleep(500);
              chunk.push(...(await page(n * 4 + k, 5).catch(() => [])));
            }
            if (!chunk.length) break;
          }
          raw.push(...chunk);
          if (chunk.length < 20) break;
        }
        const actors = parseAmfActors(raw);
        if (actors.length) {
          const now = new Date().toISOString();
          const { error } = await db.from("market_actors").upsert(
            actors.map((a) => ({
              amf_id: a.amfId,
              name: a.name,
              type_label: a.typeLabel,
              country: a.country,
              legal_form: a.legalForm,
              approval_ref: a.approvalRef,
              approval_date: a.approvalDate,
              head_office: a.headOffice,
              phone: a.phone,
              email: a.email,
              website: a.website,
              is_active: a.isActive,
              synced_at: now,
            })),
            { onConflict: "amf_id" },
          );
          if (error) throw new Error(`acteurs agréés : ${error.message}`);
          // Un acteur qui n'apparaît plus dans la liste officielle n'est plus présenté comme agréé
          await db.from("market_actors").update({ is_active: false }).lt("synced_at", now);
          result.amf.actors = actors.length;
        }
      }
      await finish(db, AMF_SOURCE, null);
    } catch (e) {
      result.amf.error = errorText(e);
      await finish(db, AMF_SOURCE, result.amf.error);
    }
  })();

  await Promise.all([brvmTask, amfTask]);
  // Avis et communiqués qui citent une obligation (code « TPCI.O77 » ou nom et années) ou un OPCVM
  // (nom complet du fonds) : rattachés à sa fiche
  if (result.brvm.added || result.amf.added) {
    const since = new Date(started - 60_000).toISOString();
    try {
      result.bondLinks = await linkBondNews(db, { since });
    } catch {
      // Le rattachement ne doit pas faire échouer la collecte
    }
    try {
      result.fundLinks = await linkFundNews(db, { since });
    } catch {
      // Idem
    }
  }
  try {
    result.notified = await notifyFollowers(db, fresh, companies);
  } catch {
    // Les notifications ne doivent pas faire échouer la collecte
  }
  return result;
}
