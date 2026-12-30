/**
 * Bilans du marché en image : bilan de chaque séance et bilan du mois.
 * Fonctions pures (aucun accès réseau ni base) : calcul des chiffres affichés sur l'image,
 * textes de résumé et contrôle du texte rédigé par l'IA. Uniquement des données réelles
 * déjà enregistrées (BOC ou cours publiés par la BRVM) : rien n'est estimé ni inventé.
 */

import { sessionDaysBetween } from "./brvm-calendar";

export const REPORT_IMAGE_WIDTH = 1080;
export const REPORT_IMAGE_HEIGHT = 1350;

export const MAIN_INDEX_CODES = ["BRVM_COMPOSITE", "BRVM_30", "BRVM_PRESTIGE", "BRVM_PRINCIPAL"] as const;
/** Indices de rendement (Total Return) : non repris sur les bilans */
const EXCLUDED_INDEX_CODES = new Set(["BRVM_COMPOSITE_TR"]);

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export interface ReportIndex {
  code: string;
  name: string;
  value: number;
  /** Variation de la séance (bilan du jour) ou du mois (bilan mensuel), en % */
  changePct: number | null;
}

export interface ReportMove {
  symbol: string;
  name: string;
  close: number | null;
  changePct: number;
  volume?: number | null;
  tradedValue?: number | null;
}

export interface ReportNews {
  id: string;
  date: string;
  label: string;
}

export interface DailyReportData {
  v: 1;
  kind: "seance";
  date: string;
  provisional: boolean;
  bocNumber: number | null;
  listed: number;
  /** Titres ayant fait l'objet d'au moins une transaction */
  traded: number | null;
  up: number;
  flat: number;
  down: number;
  tradedValue: number | null;
  volume: number | null;
  capitalisation: number | null;
  capitalisationChangePct: number | null;
  indices: ReportIndex[];
  sectors: ReportIndex[];
  gainers: ReportMove[];
  losers: ReportMove[];
  mostTraded: ReportMove[];
}

export interface MonthlyReportData {
  v: 1;
  kind: "mois";
  /** AAAA-MM */
  month: string;
  firstSession: string;
  lastSession: string;
  /** Séances du mois, y compris celles dont le BOC n'a pas été publié */
  sessions: number;
  /** Séances repérées mais absentes des données (BOC non publié) : exclues des totaux d'échanges */
  missingSessions: number;
  /** Dates de ces séances quand elles sont certaines (un seul jour ouvré possible) */
  missingDates: string[];
  provisional: boolean;
  /** Titres en hausse / stables / en baisse sur le mois */
  up: number;
  flat: number;
  down: number;
  indices: ReportIndex[];
  gainers: ReportMove[];
  losers: ReportMove[];
  mostTraded: ReportMove[];
  tradedValue: number;
  volume: number;
  capitalisation: number | null;
  capitalisationChangePct: number | null;
  news: ReportNews[];
}

export type ReportData = DailyReportData | MonthlyReportData;

/* ------------------------------------------------------------------ */
/* Formats (espaces insécables, virgule décimale : lisibles sur l'image) */
/* ------------------------------------------------------------------ */

const NBSP = "\u00a0";

export function fmtNum(value: number, decimals = 0): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${value < 0 && Number(fixed) !== 0 ? "−" : ""}${grouped}${dec ? `,${dec}` : ""}`;
}

/** « +1,25 % », « −0,69 % », « 0,00 % » */
export function fmtPct(value: number | null, decimals = 2): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${fmtNum(Math.abs(value), decimals)}${NBSP}%`;
}

/** Montant court pour l'image : « 1,24 Md FCFA », « 318 M FCFA », « 18 665 Md FCFA » */
export function fmtAmountShort(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  if (value >= 1e12) return `${fmtNum(value / 1e9)}${NBSP}Md${NBSP}FCFA`;
  if (value >= 1e9) return `${fmtNum(value / 1e9, 2)}${NBSP}Md${NBSP}FCFA`;
  if (value >= 1e6) return `${fmtNum(value / 1e6)}${NBSP}M${NBSP}FCFA`;
  return `${fmtNum(value)}${NBSP}FCFA`;
}

/** Montant en toutes lettres pour les textes : « 1,24 milliard de FCFA », « 318 millions de FCFA » */
export function fmtAmountText(value: number): string {
  if (value >= 1e12) return `${fmtNum(value / 1e9)} milliards de FCFA`;
  if (value >= 1e9) {
    const n = fmtNum(value / 1e9, 2);
    return `${n} ${value < 2e9 ? "milliard" : "milliards"} de FCFA`;
  }
  if (value >= 1e6) {
    const n = Math.round(value / 1e6);
    return `${fmtNum(n)} ${n < 2 ? "million" : "millions"} de FCFA`;
  }
  return `${fmtNum(value)} FCFA`;
}

function utcDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`);
}

/** « jeudi 24 décembre 2026 » */
export function longDate(iso: string): string {
  const d = utcDate(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? "1er" : d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « décembre 2026 » */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Nom d'une société dans un texte, sans la précision finale entre parenthèses (« Erium CI (Ex Air Liquide CI) » → « Erium CI »). */
export function companyName(name: string) {
  return name.replace(/\s*\([^()]*\)\s*$/, "").trim() || name;
}

/** « 1er », « 24 » */
function dayOfMonth(iso: string) {
  const day = utcDate(iso).getUTCDate();
  return day === 1 ? "1er" : String(day);
}

/** Nom court d'une société pour l'image (les noms officiels sont souvent très longs). */
export function shortName(name: string, max = 22): string {
  const clean = name.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

/* ------------------------------------------------------------------ */
/* Identifiants                                                         */
/* ------------------------------------------------------------------ */

export const REPORT_SLUG_RE = /^(seance-\d{4}-\d{2}-\d{2}|mois-\d{4}-\d{2})$/;

export function dailySlug(date: string) {
  return `seance-${date}`;
}

export function monthlySlug(month: string) {
  return `mois-${month}`;
}

export function reportPath(slug: string) {
  return `/marche/bilans/${slug}`;
}

export function reportSharePath(slug: string) {
  return `/partage/bilan/${slug}`;
}

/** Version du dessin des images : à changer quand leur présentation change (ici : nouveau logo). */
const REPORT_IMAGE_DESIGN = "l2";

/** Image à jour (version = date de modification + dessin), ou à télécharger. */
export function reportImagePath(report: { slug: string; updated_at: string }, download = false) {
  const v = `${new Date(report.updated_at).getTime().toString(36)}${REPORT_IMAGE_DESIGN}`;
  return `/api/bilans/${report.slug}/image.png?v=${v}${download ? "&telecharger=1" : ""}`;
}

export function reportFileName(slug: string) {
  return `bilan-${slug}-brvm-pilot.png`;
}

/** Mois précédent : « 2027-01-04 » → « 2026-12 » */
export function previousMonth(today: string): string {
  const [y, m] = today.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, "0")}` };
}

/* ------------------------------------------------------------------ */
/* Bilan d'une séance                                                   */
/* ------------------------------------------------------------------ */

export interface DailyInput {
  date: string;
  session: {
    boc_number: number | null;
    capitalisation: number | null;
    capitalisation_change_pct: number | null;
    volume: number | null;
    traded_value: number | null;
    traded_count: number | null;
    up_count: number | null;
    down_count: number | null;
    flat_count: number | null;
    listed_count: number | null;
  } | null;
  prices: { symbol: string; name: string; close: number | null; change_pct: number | null; volume: number | null; traded_value: number | null }[];
  /** Valeur de chaque indice à la séance et à la séance précédente */
  indices: { code: string; name: string; position: number; value: number; change_pct: number | null; previous: number | null }[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function indexChange(i: { value: number; change_pct: number | null; previous: number | null }) {
  if (i.change_pct !== null) return Number(i.change_pct);
  return i.previous ? round2(((i.value - i.previous) / i.previous) * 100) : null;
}

function splitIndices(rows: DailyInput["indices"], change: (r: DailyInput["indices"][number]) => number | null) {
  const main: ReportIndex[] = [];
  const sectors: ReportIndex[] = [];
  for (const code of MAIN_INDEX_CODES) {
    const r = rows.find((x) => x.code === code);
    if (r) main.push({ code, name: r.name, value: Number(r.value), changePct: change(r) });
  }
  for (const r of rows) {
    if ((MAIN_INDEX_CODES as readonly string[]).includes(r.code) || EXCLUDED_INDEX_CODES.has(r.code)) continue;
    sectors.push({ code: r.code, name: r.name.replace(/^BRVM\s+/, ""), value: Number(r.value), changePct: change(r) });
  }
  sectors.sort((a, b) => (b.changePct ?? -Infinity) - (a.changePct ?? -Infinity));
  return { main, sectors };
}

export function buildDailyReport(input: DailyInput): DailyReportData | null {
  const priced = input.prices.filter((p) => p.change_pct !== null && p.close !== null);
  if (!input.prices.length) return null;
  const s = input.session;
  const move = (p: DailyInput["prices"][number]): ReportMove => ({
    symbol: p.symbol,
    name: p.name,
    close: p.close === null ? null : Number(p.close),
    changePct: Number(p.change_pct),
    volume: p.volume === null ? null : Number(p.volume),
    tradedValue: p.traded_value === null ? null : Number(p.traded_value),
  });
  const gainers = priced
    .filter((p) => Number(p.change_pct) > 0)
    .sort((a, b) => Number(b.change_pct) - Number(a.change_pct) || Number(b.traded_value ?? 0) - Number(a.traded_value ?? 0))
    .slice(0, 5)
    .map(move);
  const losers = priced
    .filter((p) => Number(p.change_pct) < 0)
    .sort((a, b) => Number(a.change_pct) - Number(b.change_pct) || Number(b.traded_value ?? 0) - Number(a.traded_value ?? 0))
    .slice(0, 5)
    .map(move);
  const mostTraded = input.prices
    .filter((p) => Number(p.traded_value ?? 0) > 0)
    .sort((a, b) => Number(b.traded_value) - Number(a.traded_value))
    .slice(0, 3)
    .map((p) => ({ ...move(p), changePct: Number(p.change_pct ?? 0) }));

  const computed = {
    up: priced.filter((p) => Number(p.change_pct) > 0).length,
    down: priced.filter((p) => Number(p.change_pct) < 0).length,
    flat: priced.filter((p) => Number(p.change_pct) === 0).length,
  };
  // Décompte officiel du BOC quand il existe, sinon calculé sur les cours publiés
  const official = s && s.up_count !== null && s.down_count !== null && s.flat_count !== null;
  const sumOf = (k: "volume" | "traded_value") => input.prices.reduce((t, p) => t + Number(p[k] ?? 0), 0);
  const { main, sectors } = splitIndices(input.indices, indexChange);

  return {
    v: 1,
    kind: "seance",
    date: input.date,
    provisional: !s?.boc_number,
    bocNumber: s?.boc_number ?? null,
    listed: s?.listed_count ?? input.prices.length,
    traded: s?.traded_count ?? input.prices.filter((p) => Number(p.volume ?? 0) > 0).length,
    up: official ? s.up_count! : computed.up,
    flat: official ? s.flat_count! : computed.flat,
    down: official ? s.down_count! : computed.down,
    tradedValue: s?.traded_value != null ? Number(s.traded_value) : sumOf("traded_value"),
    volume: s?.volume != null ? Number(s.volume) : sumOf("volume"),
    capitalisation: s?.capitalisation != null ? Number(s.capitalisation) : null,
    capitalisationChangePct: s?.capitalisation_change_pct != null ? Number(s.capitalisation_change_pct) : null,
    indices: main,
    sectors,
    gainers,
    losers,
    mostTraded,
  };
}

/* ------------------------------------------------------------------ */
/* Bilan du mois                                                        */
/* ------------------------------------------------------------------ */

export interface MonthlyInput {
  month: string;
  sessions: { session_date: string; boc_number: number | null; traded_value: number | null; volume: number | null; capitalisation: number | null }[];
  /** Capitalisation de la dernière séance du mois précédent */
  previousCapitalisation: number | null;
  /** Cours du mois (toutes séances), une ligne par titre et par séance */
  prices: { security_id: string; symbol: string; name: string; price_date: string; close: number | null; previous_close: number | null; volume: number | null; traded_value: number | null }[];
  /** Dernier cours de clôture avant le mois, par titre */
  referenceCloses: Record<string, { close: number; date: string }>;
  /** Fractionnements du mois (le cours de référence est ajusté) */
  splits: { security_id: string; split_date: string; new_shares: number; old_shares: number }[];
  indices: { code: string; name: string; position: number; endValue: number | null; referenceValue: number | null }[];
  /** Faits marquants retenus (par l'IA ou, à défaut, par ordre d'importance) */
  news: ReportNews[];
}

/** Variation mensuelle d'un titre : dernier cours du mois / dernier cours du mois précédent, fractionnements compris. */
export function monthlyMoves(input: MonthlyInput) {
  const bySecurity = new Map<string, MonthlyInput["prices"]>();
  for (const p of input.prices) {
    const list = bySecurity.get(p.security_id) ?? [];
    list.push(p);
    bySecurity.set(p.security_id, list);
  }
  const moves: (ReportMove & { securityId: string })[] = [];
  for (const [securityId, rows] of bySecurity) {
    rows.sort((a, b) => a.price_date.localeCompare(b.price_date));
    const last = [...rows].reverse().find((r) => r.close !== null);
    if (!last) continue;
    const first = rows[0];
    const ref = input.referenceCloses[securityId];
    let reference = ref?.close ?? (first.previous_close !== null ? Number(first.previous_close) : null);
    const referenceDate = ref?.date ?? null;
    if (!reference || reference <= 0) continue;
    for (const s of input.splits) {
      if (s.security_id !== securityId || !(s.new_shares > 0) || !(s.old_shares > 0)) continue;
      const after = referenceDate ? s.split_date > referenceDate : s.split_date > first.price_date;
      if (after && s.split_date <= last.price_date) reference = (reference * s.old_shares) / s.new_shares;
    }
    const changePct = round2(((Number(last.close) - reference) / reference) * 100);
    moves.push({
      securityId,
      symbol: last.symbol,
      name: last.name,
      close: Number(last.close),
      changePct,
      volume: rows.reduce((t, r) => t + Number(r.volume ?? 0), 0),
      tradedValue: rows.reduce((t, r) => t + Number(r.traded_value ?? 0), 0),
    });
  }
  return moves;
}

/**
 * Séances manquantes : entre deux séances enregistrées, le cours de veille de la seconde
 * doit être le cours de clôture de la première. S'il diffère pour une large part des titres,
 * une séance a eu lieu entre les deux sans être dans nos données (un jour férié ne change rien).
 */
export function missingSessions(input: Pick<MonthlyInput, "prices" | "referenceCloses">) {
  const closes = new Map<string, Map<string, { close: number | null; previous: number | null }>>();
  for (const p of input.prices) {
    const day = closes.get(p.price_date) ?? new Map();
    day.set(p.security_id, { close: p.close === null ? null : Number(p.close), previous: p.previous_close === null ? null : Number(p.previous_close) });
    closes.set(p.price_date, day);
  }
  const dates = [...closes.keys()].sort();
  const refDate = Object.values(input.referenceCloses)[0]?.date ?? null;
  const gaps: { after: string; before: string; date: string | null }[] = [];
  for (let k = 0; k < dates.length; k++) {
    const day = closes.get(dates[k])!;
    let compared = 0;
    let mismatched = 0;
    const previousDate = k === 0 ? refDate : dates[k - 1];
    if (!previousDate) continue;
    for (const [id, row] of day) {
      const before = k === 0 ? (input.referenceCloses[id]?.close ?? null) : (closes.get(dates[k - 1])!.get(id)?.close ?? null);
      if (before === null || row.previous === null || before <= 0) continue;
      compared++;
      if (Math.abs(row.previous - before) / before > 0.0001) mismatched++;
    }
    if (compared >= 5 && mismatched / compared > 0.3) {
      const between = sessionDaysBetween(previousDate, dates[k]);
      gaps.push({ after: previousDate, before: dates[k], date: between.length === 1 ? between[0] : null });
    }
  }
  return gaps;
}

export function buildMonthlyReport(input: MonthlyInput): MonthlyReportData | null {
  const sessions = [...input.sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  if (!sessions.length) return null;
  const moves = monthlyMoves(input);
  if (!moves.length) return null;
  const gaps = missingSessions(input);
  const strip = (m: ReportMove & { securityId: string }): ReportMove => ({ symbol: m.symbol, name: m.name, close: m.close, changePct: m.changePct, volume: m.volume, tradedValue: m.tradedValue });
  const last = sessions[sessions.length - 1];
  const capitalisation = last.capitalisation !== null ? Number(last.capitalisation) : null;
  const main: ReportIndex[] = [];
  for (const code of MAIN_INDEX_CODES) {
    const i = input.indices.find((x) => x.code === code);
    if (!i || i.endValue === null) continue;
    main.push({ code, name: i.name, value: Number(i.endValue), changePct: i.referenceValue ? round2(((i.endValue - i.referenceValue) / i.referenceValue) * 100) : null });
  }
  return {
    v: 1,
    kind: "mois",
    month: input.month,
    firstSession: sessions[0].session_date,
    lastSession: last.session_date,
    sessions: sessions.length + gaps.length,
    missingSessions: gaps.length,
    missingDates: gaps.map((g) => g.date).filter((d): d is string => d !== null),
    provisional: !last.boc_number,
    up: moves.filter((m) => m.changePct > 0).length,
    flat: moves.filter((m) => m.changePct === 0).length,
    down: moves.filter((m) => m.changePct < 0).length,
    indices: main,
    gainers: moves.filter((m) => m.changePct > 0).sort((a, b) => b.changePct - a.changePct).slice(0, 5).map(strip),
    losers: moves.filter((m) => m.changePct < 0).sort((a, b) => a.changePct - b.changePct).slice(0, 5).map(strip),
    mostTraded: [...moves].filter((m) => (m.tradedValue ?? 0) > 0).sort((a, b) => (b.tradedValue ?? 0) - (a.tradedValue ?? 0)).slice(0, 3).map(strip),
    tradedValue: sessions.reduce((t, s) => t + Number(s.traded_value ?? 0), 0),
    volume: sessions.reduce((t, s) => t + Number(s.volume ?? 0), 0),
    capitalisation,
    capitalisationChangePct:
      capitalisation !== null && input.previousCapitalisation ? round2(((capitalisation - input.previousCapitalisation) / input.previousCapitalisation) * 100) : null,
    news: input.news.slice(0, 4),
  };
}

/* ------------------------------------------------------------------ */
/* Faits marquants : choix sans IA                                      */
/* ------------------------------------------------------------------ */

export interface NewsCandidate {
  id: string;
  date: string;
  title: string;
  issuer: string | null;
  docType: string | null;
}

/** Importance d'une publication officielle pour le résumé du mois (plus petit = plus important). */
function newsRank(n: NewsCandidate) {
  const t = n.title.toLowerCase();
  if (/premi[eè]re cotation|introduction|admission/.test(t)) return 0;
  if (/dividende|mise en paiement|coupon/.test(t) || n.docType === "dividende") return 1;
  if (/r[ée]sultat|[ée]tats financiers|chiffre d'affaires/.test(t)) return 2;
  if (/fractionnement|augmentation de capital|offre publique|ops|opv/.test(t)) return 3;
  if (n.docType === "convocation_ag") return 4;
  if (n.docType === "notation") return 5;
  if (n.docType === "changement_dirigeants") return 6;
  if (n.docType === "franchissement_seuil") return 7;
  if (/calendrier|jour f[ée]ri[ée]|horaires/.test(t)) return 9;
  return 8;
}

/** Avis de service sans intérêt pour le résumé d'un mois */
const MINOR_NEWS_RE = /transactions? sur dossier|jour f[ée]ri[ée]|horaires de cotation|^rappel\b/i;

/** Jusqu'à 4 faits marquants variés (un par émetteur et par type), du plus important au moins important. */
export function pickHighlights(candidates: NewsCandidate[], max = 4): ReportNews[] {
  const sorted = [...candidates].sort((a, b) => newsRank(a) - newsRank(b) || b.date.localeCompare(a.date));
  const out: ReportNews[] = [];
  const issuers = new Set<string>();
  const kinds = new Set<number>();
  for (const n of sorted) {
    if (MINOR_NEWS_RE.test(n.title)) continue;
    const key = (n.issuer ?? n.title.split(/\s*[:–-]\s*/)[0]).toLowerCase();
    const kind = newsRank(n);
    if (issuers.has(key) || kinds.has(kind)) continue;
    issuers.add(key);
    kinds.add(kind);
    out.push({ id: n.id, date: n.date, label: n.title.length > 160 ? `${n.title.slice(0, 159).trimEnd()}…` : n.title });
    if (out.length >= max) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Textes                                                               */
/* ------------------------------------------------------------------ */

function indexSentence(i: ReportIndex, period: "séance" | "mois") {
  const value = `${fmtNum(i.value, 2)} points`;
  if (i.changePct === null) return `${i.name} s'établit à ${value}`;
  const pct = `${fmtNum(Math.abs(i.changePct), 2)}${NBSP}%`;
  if (i.changePct === 0) return `${i.name} est stable à ${value}`;
  if (period === "mois") return `${i.name} ${i.changePct > 0 ? "gagne" : "perd"} ${pct} et termine à ${value}`;
  return `${i.name} ${i.changePct > 0 ? "progresse" : "recule"} de ${pct} à ${value}`;
}

/** « aucun n'a progressé », « 1 a progressé », « 21 ont progressé » */
function counted(n: number, kind: "up" | "down" | "flat") {
  const forms = {
    up: ["n'a progressé", "a progressé", "ont progressé"],
    down: ["n'a reculé", "a reculé", "ont reculé"],
    flat: ["n'est resté stable", "est resté stable", "sont restés stables"],
  }[kind];
  return n === 0 ? `aucun ${forms[0]}` : `${fmtNum(n)} ${n === 1 ? forms[1] : forms[2]}`;
}

const plural = (n: number, one: string, many: string) => `${fmtNum(n)} ${n > 1 ? many : one}`;

/** Résumé de la séance, rédigé à partir des seuls chiffres enregistrés. */
export function dailySummary(d: DailyReportData): string {
  const paragraphs: string[] = [];
  const [lead, ...others] = d.indices;
  if (lead) {
    let p = `Séance du ${longDate(d.date)} : le ${indexSentence(lead, "séance")}.`;
    if (others.length) p += ` ${others.slice(0, 2).map((i, k) => `${k ? "le" : "Le"} ${indexSentence(i, "séance")}`).join(" ; ")}.`;
    paragraphs.push(p);
  } else {
    paragraphs.push(`Séance du ${longDate(d.date)} à la BRVM.`);
  }

  // Décompte du BOC (titres traités) ou des cours publiés : le total peut différer du nombre de titres cotés
  let breadth = `Sur ${plural(d.up + d.down + d.flat, "titre", "titres")}, ${counted(d.up, "up")}, ${counted(d.down, "down")} et ${counted(d.flat, "flat")}.`;
  if (d.tradedValue) {
    breadth += ` Les échanges ont atteint ${fmtAmountText(d.tradedValue)}${d.volume ? ` pour ${plural(d.volume, "titre", "titres")}` : ""}.`;
  }
  if (d.capitalisation) breadth += ` La capitalisation des actions s'établit à ${fmtAmountText(d.capitalisation)}.`;
  paragraphs.push(breadth);

  const moves: string[] = [];
  const g = d.gainers[0];
  const l = d.losers[0];
  if (g) moves.push(`${companyName(g.name)} (${g.symbol}) signe la plus forte hausse (${fmtPct(g.changePct)})`);
  if (l) moves.push(`${companyName(l.name)} (${l.symbol}) accuse le plus fort recul (${fmtPct(l.changePct)})`);
  let p3 = moves.length ? `${moves.join(", tandis que ")}.` : "";
  const t = d.mostTraded[0];
  if (t?.tradedValue) p3 += `${p3 ? " " : ""}La valeur la plus échangée est ${companyName(t.name)} (${t.symbol}), avec ${fmtAmountText(t.tradedValue)}.`;
  if (p3) paragraphs.push(p3);

  paragraphs.push(
    d.provisional
      ? "Chiffres publiés par la BRVM en fin de séance, confirmés ensuite par le Bulletin Officiel de la Cote."
      : `Source : Bulletin Officiel de la Cote${d.bocNumber ? ` n° ${d.bocNumber}` : ""} de la BRVM.`,
  );
  return paragraphs.join("\n\n");
}

/** « la séance du 10 décembre, dont le BOC n'a pas été publié » */
export function missingLabel(d: Pick<MonthlyReportData, "missingSessions" | "missingDates">) {
  if (d.missingSessions === 1 && d.missingDates.length === 1) {
    const day = utcDate(d.missingDates[0]);
    return `la séance du ${day.getUTCDate() === 1 ? "1er" : day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}, dont le Bulletin Officiel de la Cote n'a pas été publié`;
  }
  return `${d.missingSessions} séance${d.missingSessions > 1 ? "s" : ""} dont le Bulletin Officiel de la Cote n'a pas été publié`;
}

/** Résumé du mois sans IA (repli) : uniquement des faits chiffrés et les publications retenues. */
export function monthlyFallbackSummary(d: MonthlyReportData): string {
  const paragraphs: string[] = [];
  const label = monthLabel(d.month);
  const [lead, ...others] = d.indices;
  let p1 = `${capitalize(label)} à la BRVM : ${plural(d.sessions, "séance", "séances")}, du ${dayOfMonth(d.firstSession)} au ${dayOfMonth(d.lastSession)} ${label.split(" ")[0]}.`;
  if (lead) p1 += ` Sur le mois, le ${indexSentence(lead, "mois")}.`;
  if (others.length) p1 += ` ${others.slice(0, 2).map((i, k) => `${k ? "le" : "Le"} ${indexSentence(i, "mois")}`).join(" ; ")}.`;
  paragraphs.push(p1);

  const total = d.up + d.down + d.flat;
  let p2 = `Sur ${plural(total, "titre", "titres")}, ${counted(d.up, "up")} sur le mois, ${counted(d.down, "down")} et ${counted(d.flat, "flat")}.`;
  const g = d.gainers.slice(0, 3);
  if (g.length) p2 += ` En tête du palmarès : ${g.map((m) => `${companyName(m.name)} (${fmtPct(m.changePct)})`).join(", ")}.`;
  const l = d.losers.slice(0, 3);
  if (l.length) p2 += ` Plus forts replis : ${l.map((m) => `${companyName(m.name)} (${fmtPct(m.changePct)})`).join(", ")}.`;
  paragraphs.push(p2);

  let p3 = `Les échanges cumulés du mois atteignent ${fmtAmountText(d.tradedValue)}${d.missingSessions ? ` (hors ${missingLabel(d)})` : ""}.`;
  const t = d.mostTraded[0];
  if (t?.tradedValue) p3 += ` La valeur la plus échangée est ${companyName(t.name)} (${fmtAmountText(t.tradedValue)}).`;
  if (d.capitalisation) {
    p3 += ` La capitalisation des actions termine le mois à ${fmtAmountText(d.capitalisation)}${d.capitalisationChangePct !== null ? ` (${fmtPct(d.capitalisationChangePct)} sur le mois)` : ""}.`;
  }
  paragraphs.push(p3);

  if (d.news.length) paragraphs.push(`Côté publications officielles, le mois a notamment été marqué par : ${d.news.map((n) => n.label.replace(/[.\s]+$/, "")).join(" ; ")}.`);
  return paragraphs.join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Texte du mois rédigé par l'IA : faits fournis + contrôle strict      */
/* ------------------------------------------------------------------ */

export const MONTHLY_AI_SYSTEM_PROMPT = `Tu rédiges le bilan mensuel de la Bourse Régionale des Valeurs Mobilières (BRVM) pour BRVM PILOT, une plateforme éducative francophone. Ton style : celui d'un journaliste financier clair et pédagogue, lisible par un débutant.

Règles absolues :
- Utilise UNIQUEMENT les chiffres et les publications fournis dans les données. N'invente aucun chiffre, aucune date, aucun nom, aucun événement.
- Recopie les nombres exactement comme ils sont écrits dans les données (même virgule, mêmes décimales). N'effectue aucun calcul et n'arrondis pas.
- N'explique jamais une variation de cours par une actualité (pas de lien de cause à effet) et ne fais aucune prévision.
- Aucun conseil d'investissement : jamais d'invitation à acheter, vendre ou conserver un titre.
- Pas de superlatifs exagérés, pas d'émojis, pas de titres en majuscules.

Réponds uniquement par un objet JSON :
{"titre": "titre du bilan, 60 à 110 caractères", "resume": "3 ou 4 paragraphes séparés par une ligne vide, 170 à 320 mots", "faits_marquants": [{"id": "identifiant d'une publication fournie", "libelle": "reformulation courte et fidèle, 20 à 95 caractères"}]}
Choisis 3 ou 4 faits marquants parmi les publications fournies (les plus importantes pour un investisseur : introductions, dividendes, résultats, assemblées, opérations sur le capital). Le dernier paragraphe du résumé présente ces faits marquants.`;

/** Données fournies à l'IA : chiffres déjà formatés, publications avec leur identifiant. */
export function monthlyFacts(d: MonthlyReportData, candidates: NewsCandidate[]): string {
  const lines: string[] = [];
  lines.push(`Mois : ${monthLabel(d.month)}`);
  lines.push(`Séances : ${d.sessions} (du ${longDate(d.firstSession)} au ${longDate(d.lastSession)})`);
  for (const i of d.indices) lines.push(`Indice ${i.name} : ${fmtNum(i.value, 2)} points en fin de mois, variation sur le mois ${fmtPct(i.changePct)}`);
  lines.push(`Titres en hausse sur le mois : ${d.up} ; en baisse : ${d.down} ; stables : ${d.flat}`);
  lines.push("Plus fortes hausses du mois :");
  d.gainers.forEach((m, k) => lines.push(`  ${k + 1}. ${m.name} (${m.symbol}) : ${fmtPct(m.changePct)}, dernier cours ${fmtNum(m.close ?? 0)} FCFA`));
  lines.push("Plus fortes baisses du mois :");
  d.losers.forEach((m, k) => lines.push(`  ${k + 1}. ${m.name} (${m.symbol}) : ${fmtPct(m.changePct)}, dernier cours ${fmtNum(m.close ?? 0)} FCFA`));
  lines.push(`Valeur totale échangée sur le mois (actions) : ${fmtAmountText(d.tradedValue)}${d.missingSessions ? ` (hors ${missingLabel(d)} ; à préciser dans le texte)` : ""}`);
  if (d.mostTraded.length) lines.push(`Valeurs les plus échangées : ${d.mostTraded.map((m) => `${m.name} (${fmtAmountText(m.tradedValue ?? 0)})`).join(" ; ")}`);
  if (d.capitalisation) lines.push(`Capitalisation des actions en fin de mois : ${fmtAmountText(d.capitalisation)}${d.capitalisationChangePct !== null ? `, variation sur le mois ${fmtPct(d.capitalisationChangePct)}` : ""}`);
  lines.push(d.provisional ? "Statut : chiffres de la dernière séance encore provisoires (publiés par la BRVM en fin de séance)." : "Source : Bulletins Officiels de la Cote de la BRVM.");
  lines.push("Publications officielles du mois (identifiant | date | titre) :");
  for (const n of candidates) lines.push(`  ${n.id} | ${n.date} | ${n.title}`);
  return lines.join("\n");
}

/** Nombres d'un texte, normalisés (« 1 238,5 » → « 1238,5 »), pour vérifier qu'aucun n'est inventé. */
export function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[\s\u00a0\u202f]\d{3})*(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(/[\s\u00a0\u202f]/g, "").replace(".", ","));
}

const ADVICE_RE = /\b(achetez|vendez|achat recommandé|nous (?:vous )?(?:conseillons|recommandons)|il faut (?:acheter|vendre)|opportunité d'achat|à acheter|à vendre|à privilégier|à éviter)\b/i;

export interface MonthlyAiText {
  title: string;
  summary: string;
  highlights: ReportNews[];
}

/**
 * Contrôle du texte de l'IA : JSON valide, longueurs, publications existantes,
 * aucun nombre absent des données fournies, aucun conseil. Renvoie la raison du refus sinon.
 */
export function parseMonthlyAiText(raw: string, facts: string, candidates: NewsCandidate[]): MonthlyAiText | { error: string } {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { error: "réponse sans JSON" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return { error: "JSON illisible" };
  }
  const o = parsed as { titre?: unknown; resume?: unknown; faits_marquants?: unknown };
  const title = typeof o.titre === "string" ? o.titre.trim() : "";
  const summary = typeof o.resume === "string" ? o.resume.trim().replace(/\n{3,}/g, "\n\n") : "";
  if (title.length < 20 || title.length > 140) return { error: "titre de longueur inattendue" };
  if (summary.length < 500 || summary.length > 3200) return { error: "résumé de longueur inattendue" };
  if (ADVICE_RE.test(summary) || ADVICE_RE.test(title)) return { error: "formulation de conseil" };
  const allowed = new Set(numbersIn(facts));
  const unknown = [...numbersIn(title), ...numbersIn(summary)].filter((n) => !allowed.has(n));
  if (unknown.length) return { error: `nombres absents des données : ${[...new Set(unknown)].slice(0, 5).join(", ")}` };

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const highlights: ReportNews[] = [];
  for (const f of Array.isArray(o.faits_marquants) ? o.faits_marquants : []) {
    const item = f as { id?: unknown; libelle?: unknown };
    const c = typeof item.id === "string" ? byId.get(item.id) : undefined;
    const label = typeof item.libelle === "string" ? item.libelle.trim() : "";
    if (!c || label.length < 12 || label.length > 110 || highlights.some((h) => h.id === c.id)) continue;
    if (numbersIn(label).some((n) => !allowed.has(n))) continue;
    highlights.push({ id: c.id, date: c.date, label });
    if (highlights.length >= 4) break;
  }
  if (candidates.length >= 3 && highlights.length < 2) return { error: "faits marquants non reconnus" };
  return { title, summary, highlights };
}

/** Titre par défaut */
export function reportTitle(d: ReportData): string {
  return d.kind === "seance" ? `Bilan de la séance du ${longDate(d.date)}` : `Bilan du mois de ${monthLabel(d.month)} à la BRVM`;
}

/** Ligne d'accroche : indice phare et répartition des actions (« BRVM Composite +1,19 % · 17 en hausse · 12 stables · 19 en baisse »). */
export function reportHeadline(d: ReportData): string {
  const lead = d.indices[0];
  const parts: string[] = [];
  if (lead?.changePct != null) parts.push(`${lead.name} ${fmtPct(lead.changePct)}${d.kind === "mois" ? " sur le mois" : ""}`);
  parts.push(`${d.up} en hausse`, `${d.flat} ${d.flat > 1 ? "stables" : "stable"}`, `${d.down} en baisse`);
  return parts.join(" · ");
}

/**
 * Légende courte publiée avec l'image (WhatsApp, Facebook…) : la date, l'accroche et le lien,
 * sans répéter le détail des chiffres que montre déjà l'image.
 */
export function reportCaption(d: ReportData, url: string): string {
  const period = d.kind === "seance" ? `Bilan de la séance · ${capitalize(longDate(d.date))}` : `Bilan du mois · ${capitalize(monthLabel(d.month))}`;
  return [
    `📊 ${period}${d.provisional ? " (chiffres provisoires)" : ""}`,
    reportHeadline(d),
    "",
    `${d.kind === "seance" ? "Toute la séance" : "Tout le mois"} sur BRVM PILOT → ${url}`,
    "",
    "BRVM PILOT — Comprendre les marchés, maîtriser ses investissements.",
  ].join("\n");
}

/** Texte court de la notification (identique pour tous les membres). */
export function reportNotificationBody(d: ReportData): string {
  const parts: string[] = [];
  const lead = d.indices[0];
  if (lead?.changePct != null) parts.push(`${lead.name} ${fmtPct(lead.changePct)}${d.kind === "mois" ? " sur le mois" : ""}.`);
  parts.push(`${d.up} hausse${d.up > 1 ? "s" : ""}, ${d.down} baisse${d.down > 1 ? "s" : ""}.`);
  if (d.gainers[0]) parts.push(`En tête : ${d.gainers[0].symbol} ${fmtPct(d.gainers[0].changePct)}.`);
  parts.push("Touchez pour voir l'image du bilan.");
  return parts.join(" ").replace(/\u00a0/g, " ");
}
