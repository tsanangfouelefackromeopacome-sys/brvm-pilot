/**
 * Reprise de l'historique officiel à partir des anciens Bulletins Officiels de la Cote (brvm.org).
 *
 * 1. Téléchargement poli (robots.txt de brvm.org : Crawl-delay 10 s), du plus récent au plus ancien.
 *    Seul le texte extrait de chaque bulletin est gardé (fichier .json.gz), pas le PDF :
 *      npx tsx scripts/boc-historique.mts telecharger 2025-01-02 2026-11-25 dossier/
 * 2. Lecture avec le lecteur de l'import quotidien (mêmes contrôles) et préparation des requêtes SQL,
 *    un fichier par mois :
 *      npx tsx scripts/boc-historique.mts sql dossier/ sortie/
 *
 * Les requêtes n'ajoutent que ce qui manque (« on conflict do nothing ») : cours des actions déjà
 * suivies, indices déjà connus, valeurs liquidatives des OPCVM déjà connus et chiffres de séance.
 * Elles ne créent aucune société, ne changent aucun secteur et n'envoient aucune notification.
 * Un bulletin qui ne passe pas les contrôles est écarté (mieux vaut un trou qu'une donnée fausse).
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { parseBocFunds, validateBocFunds } from "../src/lib/market/boc/funds";
import { parseBoc, validateBoc } from "../src/lib/market/boc/parse";
import { toImportPayload } from "../src/lib/market/boc/payload";
import { extractBocPdf } from "../src/lib/market/boc/pdf";
import type { FundPdfPage, PdfPage } from "../src/lib/market/boc/types";

const UA = "BRVM-PILOT/1.0 (application educative ; lecture du BOC public)";
const BASE = "https://www.brvm.org/sites/default/files/";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function telecharger(from: string, to: string, out: string) {
  mkdirSync(out, { recursive: true });
  const tmp = join(out, ".tmp.pdf");
  const log = (m: string) => {
    appendFileSync(join(out, "journal.txt"), `${new Date().toISOString().slice(0, 19)} ${m}\n`);
    console.log(m);
  };
  const get = async (url: string, head = false) => {
    let code = 0;
    try {
      const args = ["-s", "-m", "180", "-A", UA, "-w", "%{http_code}", "-o", head ? "/dev/null" : tmp, ...(head ? ["-I"] : []), url];
      code = Number(execFileSync("curl", args, { encoding: "utf8" }).trim());
    } catch {
      code = 0;
    }
    await sleep(10_000);
    if (!head && code === 200 && readFileSync(tmp).subarray(0, 4).toString() !== "%PDF") code = -1;
    return code;
  };
  const days: string[] = [];
  for (let d = new Date(`${to}T12:00:00Z`); d >= new Date(`${from}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1)) {
    if (d.getUTCDay() % 6 !== 0) days.push(d.toISOString().slice(0, 10));
  }
  for (const day of days) {
    const ymd = day.replaceAll("-", "");
    if (existsSync(join(out, `${ymd}.json.gz`)) || existsSync(join(out, `${ymd}.absent`))) continue;
    // Version corrigée d'abord (« _2 », parfois « _3 »), sinon la version simple
    let url: string | null = null;
    if ((await get(`${BASE}boc_${ymd}_2.pdf`)) === 200) {
      url = `${BASE}boc_${ymd}_2.pdf`;
      if ((await get(`${BASE}boc_${ymd}_3.pdf`, true)) === 200 && (await get(`${BASE}boc_${ymd}_3.pdf`)) === 200) url = `${BASE}boc_${ymd}_3.pdf`;
    } else if ((await get(`${BASE}boc_${ymd}.pdf`)) === 200) {
      url = `${BASE}boc_${ymd}.pdf`;
    }
    if (!url) {
      writeFileSync(join(out, `${ymd}.absent`), "");
      log(`${day} : aucun bulletin (jour férié ?)`);
      continue;
    }
    try {
      const read = await extractBocPdf(new Uint8Array(readFileSync(tmp)));
      writeFileSync(join(out, `${ymd}.json.gz`), gzipSync(JSON.stringify({ day, url, ...read })));
      log(`${day} : ok (${url.split("/").pop()})`);
    } catch (e) {
      writeFileSync(join(out, `${ymd}.erreur`), e instanceof Error ? e.message : String(e));
      log(`${day} : PDF illisible`);
    }
    rmSync(tmp, { force: true });
  }
}

type Extracted = { day: string; url: string; pages: PdfPage[]; fundPages: FundPdfPage[]; fundError?: string };
type Row = Record<string, unknown>;

/** Littéral jsonb sans risque d'échappement (chaîne « dollar-quoted »). */
const jsonb = (rows: Row[]) => `$json$${JSON.stringify(rows)}$json$::jsonb`;

function sqlFor(sessions: Row[], prices: Row[], indices: Row[], navs: Row[]) {
  const parts = ["begin;"];
  if (sessions.length)
    parts.push(`insert into public.market_sessions (session_date, boc_number, source_url, capitalisation, capitalisation_change_pct, volume, traded_value,
  traded_count, up_count, down_count, flat_count, bond_capitalisation, bond_volume, bond_traded_value, market_per, market_net_yield,
  listed_count, sgi_count, source_id, imported_at)
select r.session_date, r.boc_number, r.source_url, r.capitalisation, r.capitalisation_change_pct, r.volume, r.traded_value,
  r.traded_count, r.up_count, r.down_count, r.flat_count, r.bond_capitalisation, r.bond_volume, r.bond_traded_value, r.market_per,
  r.market_net_yield, r.listed_count, r.sgi_count, (select id from public.data_sources where code = 'boc_brvm'), now()
from jsonb_to_recordset(${jsonb(sessions)}) as r(session_date date, boc_number int, source_url text, capitalisation numeric,
  capitalisation_change_pct numeric, volume bigint, traded_value numeric, traded_count smallint, up_count smallint, down_count smallint,
  flat_count smallint, bond_capitalisation numeric, bond_volume bigint, bond_traded_value numeric, market_per numeric,
  market_net_yield numeric, listed_count smallint, sgi_count smallint)
on conflict (session_date) do nothing;`);
  if (prices.length)
    parts.push(`insert into public.market_prices (security_id, price_date, open, close, volume, traded_value, previous_close, change_pct,
  ytd_change_pct, reference_price, per, net_yield, last_dividend_net, last_dividend_date, suspended, source_id, is_demo)
select s.id, r.price_date, r.open, r.close, coalesce(r.volume, 0), coalesce(r.traded_value, 0), r.previous_close, r.change_pct,
  r.ytd_change_pct, r.reference_price, r.per, r.net_yield, r.last_dividend_net, r.last_dividend_date, coalesce(r.suspended, false),
  (select id from public.data_sources where code = 'boc_brvm'), false
from jsonb_to_recordset(${jsonb(prices)}) as r(symbol text, price_date date, open numeric, close numeric, volume bigint,
  traded_value numeric, previous_close numeric, change_pct numeric, ytd_change_pct numeric, reference_price numeric, per numeric,
  net_yield numeric, last_dividend_net numeric, last_dividend_date date, suspended boolean)
join public.securities s on s.symbol = r.symbol
where r.close is not null
on conflict (security_id, price_date) do nothing;`);
  if (indices.length)
    parts.push(`insert into public.market_index_values (index_id, value_date, value, change_pct, ytd_change_pct, source_id, is_demo)
select i.id, r.value_date, r.value, r.change_pct, r.ytd_change_pct, (select id from public.data_sources where code = 'boc_brvm'), false
from jsonb_to_recordset(${jsonb(indices)}) as r(code text, value_date date, value numeric, change_pct numeric, ytd_change_pct numeric)
join public.market_indices i on i.code = r.code
on conflict (index_id, value_date) do nothing;`);
  if (navs.length)
    parts.push(`insert into public.fund_navs (fund_id, nav_date, nav, session_date)
select f.id, r.nav_date, r.nav, r.session_date
from jsonb_to_recordset(${jsonb(navs)}) as r(name_key text, nav_date date, nav numeric, session_date date)
join public.funds f on f.name_key = r.name_key
where r.nav > 0
on conflict (fund_id, nav_date) do nothing;`);
  parts.push("commit;");
  return parts.join("\n\n") + "\n";
}

function sql(dir: string, out: string) {
  mkdirSync(out, { recursive: true });
  const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz")).sort();
  const byMonth = new Map<string, { sessions: Row[]; prices: Row[]; indices: Row[] }>();
  // Valeur liquidative : la plus récente publication l'emporte (un bulletin corrige le précédent)
  const navs = new Map<string, Row>();
  const skipped: string[] = [];
  const fundSkipped: string[] = [];
  const closes = new Map<string, { day: string; close: number }>();
  const adjustments: string[] = [];
  const symbols = new Map<string, number>();

  for (const file of files) {
    const x = JSON.parse(gunzipSync(readFileSync(join(dir, file))).toString()) as Extracted;
    let boc;
    try {
      boc = parseBoc(x.pages);
    } catch (e) {
      skipped.push(`${x.day} : ${e instanceof Error ? e.message : e}`);
      continue;
    }
    const problems = validateBoc(boc, x.day);
    if (problems.length) {
      skipped.push(`${x.day} : ${problems.join(" ")}`);
      continue;
    }
    const payload = toImportPayload(boc, x.url);
    const month = x.day.slice(0, 7);
    const m = byMonth.get(month) ?? { sessions: [], prices: [], indices: [] };
    byMonth.set(month, m);
    m.sessions.push(payload.session);
    for (const q of payload.quotes) {
      const { company_name: _n, slug: _s, sector: _c, country: _p, ...rest } = q;
      m.prices.push({ ...rest, price_date: x.day });
      symbols.set(q.symbol, (symbols.get(q.symbol) ?? 0) + 1);
      // Cours précédent publié différent de la clôture de la veille : fractionnement, attribution…
      const before = closes.get(q.symbol);
      if (before && q.previous_close != null && Math.abs(q.previous_close / before.close - 1) > 0.02) {
        adjustments.push(`${x.day} ${q.symbol} : clôture du ${before.day} = ${before.close}, cours précédent publié = ${q.previous_close} (× ${(before.close / q.previous_close).toFixed(3)})`);
      }
      if (q.close != null) closes.set(q.symbol, { day: x.day, close: q.close });
    }
    for (const i of payload.indices) m.indices.push({ code: i.code, value_date: x.day, value: i.value, change_pct: i.change_pct, ytd_change_pct: i.ytd_change_pct });

    if (x.fundError) {
      fundSkipped.push(`${x.day} : ${x.fundError}`);
      continue;
    }
    try {
      const funds = parseBocFunds(x.fundPages, x.day);
      const fundProblems = validateBocFunds(funds);
      if (fundProblems.length) {
        fundSkipped.push(`${x.day} : ${fundProblems.join(" ")}`);
        continue;
      }
      for (const f of funds.funds) {
        for (const [date, nav] of [
          [f.previousNavDate, f.previousNav],
          [f.navDate, f.nav],
        ] as const) {
          if (!date || !nav) continue;
          navs.set(`${f.key}|${date}`, { name_key: f.key, nav_date: date, nav, session_date: x.day });
        }
      }
    } catch (e) {
      fundSkipped.push(`${x.day} : ${e instanceof Error ? e.message : e}`);
    }
  }

  const navsByMonth = new Map<string, Row[]>();
  for (const n of navs.values()) {
    const month = String(n.session_date).slice(0, 7);
    navsByMonth.set(month, [...(navsByMonth.get(month) ?? []), n]);
  }
  let sessions = 0;
  for (const month of [...new Set([...byMonth.keys(), ...navsByMonth.keys()])].sort()) {
    const m = byMonth.get(month) ?? { sessions: [], prices: [], indices: [] };
    sessions += m.sessions.length;
    writeFileSync(join(out, `historique-${month}.sql`), sqlFor(m.sessions, m.prices, m.indices, navsByMonth.get(month) ?? []));
  }
  const report = [
    `${files.length} bulletins lus, ${sessions} séances retenues, ${skipped.length} écartées.`,
    `${navs.size} valeurs liquidatives d'OPCVM (${fundSkipped.length} bulletins sans OPCVM lisibles).`,
    "",
    "Bulletins écartés :",
    ...skipped.map((s) => `- ${s}`),
    "",
    "OPCVM non lus :",
    ...fundSkipped.map((s) => `- ${s}`),
    "",
    "Cours précédents ajustés par la BRVM (dividende détaché, fractionnement, attribution gratuite… ; comparer avec stock_splits) :",
    ...adjustments.map((s) => `- ${s}`),
    "",
    "Symboles lus (nombre de séances) :",
    [...symbols.entries()].sort().map(([s, n]) => `${s} ${n}`).join(", "),
  ].join("\n");
  writeFileSync(join(out, "rapport.txt"), report + "\n");
  console.log(report.split("\n").slice(0, 2).join("\n"));
}

const [cmd, a, b, c] = process.argv.slice(2);
if (cmd === "telecharger" && a && b && c) await telecharger(a, b, c);
else if (cmd === "sql" && a && b) sql(a, b);
else {
  console.error("Usage :\n  npx tsx scripts/boc-historique.mts telecharger AAAA-MM-JJ AAAA-MM-JJ dossier/\n  npx tsx scripts/boc-historique.mts sql dossier/ sortie/");
  process.exit(1);
}
