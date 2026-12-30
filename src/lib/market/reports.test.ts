import { describe, expect, it } from "vitest";
import {
  buildDailyReport,
  buildMonthlyReport,
  companyName,
  dailySummary,
  fmtAmountShort,
  fmtAmountText,
  fmtPct,
  missingSessions,
  monthBounds,
  monthlyFacts,
  monthlyFallbackSummary,
  monthlyMoves,
  numbersIn,
  parseMonthlyAiText,
  pickHighlights,
  previousMonth,
  reportCaption,
  reportHeadline,
  reportImagePath,
  reportNotificationBody,
  type DailyInput,
  type MonthlyInput,
  type NewsCandidate,
} from "./reports";

const NB = "\u00a0";

describe("formats", () => {
  it("écrit les pourcentages et montants à la française, signe moins typographique", () => {
    expect(fmtPct(1.234)).toBe(`+1,23${NB}%`);
    expect(fmtPct(-0.69)).toBe(`−0,69${NB}%`);
    expect(fmtPct(0)).toBe(`0,00${NB}%`);
    expect(fmtPct(null)).toBe("—");
    expect(fmtAmountShort(1_238_128_351)).toBe(`1,24${NB}Md${NB}FCFA`);
    expect(fmtAmountShort(18_664_635_006_250)).toBe(`18${NB}665${NB}Md${NB}FCFA`);
    expect(fmtAmountShort(318_400_000)).toBe(`318${NB}M${NB}FCFA`);
    expect(fmtAmountText(1_350_000_000)).toBe("1,35 milliard de FCFA");
    expect(fmtAmountText(25_650_000_000)).toBe(`25,65 milliards de FCFA`);
    expect(fmtAmountText(241_000_000)).toBe("241 millions de FCFA");
  });

  it("calcule le mois précédent et les bornes d'un mois", () => {
    expect(previousMonth("2027-01-04")).toBe("2026-12");
    expect(previousMonth("2026-12-03")).toBe("2026-11");
    expect(monthBounds("2028-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
  });

  it("version de l'image et téléchargement", () => {
    const path = reportImagePath({ slug: "seance-2026-12-22", updated_at: "2026-12-22T18:00:00Z" });
    expect(path).toMatch(/^\/api\/bilans\/seance-2026-12-22\/image\.png\?v=[a-z0-9]+$/);
    expect(reportImagePath({ slug: "mois-2026-12", updated_at: "2027-01-04T07:00:00Z" }, true)).toMatch(/&telecharger=1$/);
  });

  it("retire la précision finale entre parenthèses du nom d'une société", () => {
    expect(companyName("Erium CI (Ex Air Liquide CI)")).toBe("Erium CI");
    expect(companyName("Sonatel")).toBe("Sonatel");
  });
});

const price = (symbol: string, change_pct: number | null, traded_value = 1_000_000, close = 1000) => ({ symbol, name: `Société ${symbol}`, close, change_pct, volume: 100, traded_value });

const dailyInput = (overrides: Partial<DailyInput> = {}): DailyInput => ({
  date: "2026-12-22",
  session: {
    boc_number: 244,
    capitalisation: 18_798_000_000_000,
    capitalisation_change_pct: 0.59,
    volume: 1_517_172,
    traded_value: 1_350_000_000,
    traded_count: 46,
    up_count: 19,
    down_count: 20,
    flat_count: 7,
    listed_count: 48,
  },
  prices: [price("AAA", 7.5, 5e6), price("BBB", 6.32), price("CCC", -5.6), price("DDD", 0), price("EEE", -2, 9e8), price("FFF", null)],
  indices: [
    { code: "BRVM_COMPOSITE", name: "BRVM Composite", position: 1, value: 479.35, change_pct: 0.59, previous: 476.54 },
    { code: "BRVM_30", name: "BRVM 30", position: 2, value: 232.85, change_pct: null, previous: 231.53 },
    { code: "BRVM_COMPOSITE_TR", name: "BRVM Composite Total Return", position: 5, value: 193.17, change_pct: 0.59, previous: null },
    { code: "BRVM_INDUSTRIELS", name: "BRVM Industriels", position: 10, value: 176.54, change_pct: 2.79, previous: null },
    { code: "BRVM_ENERGIE", name: "BRVM Énergie", position: 10, value: 152.42, change_pct: -1.1, previous: null },
  ],
  ...overrides,
});

describe("bilan d'une séance", () => {
  it("reprend le décompte officiel du BOC et classe hausses, baisses et échanges", () => {
    const d = buildDailyReport(dailyInput())!;
    expect(d).toMatchObject({ provisional: false, bocNumber: 244, up: 19, down: 20, flat: 7, listed: 48, tradedValue: 1_350_000_000 });
    expect(d.gainers.map((m) => m.symbol)).toEqual(["AAA", "BBB"]);
    expect(d.losers.map((m) => m.symbol)).toEqual(["CCC", "EEE"]);
    expect(d.mostTraded[0].symbol).toBe("EEE");
    // Indice de rendement exclu ; variation calculée si le BOC ne la donne pas ; secteurs triés
    expect(d.indices.map((i) => i.code)).toEqual(["BRVM_COMPOSITE", "BRVM_30"]);
    expect(d.indices[1].changePct).toBe(0.57);
    expect(d.sectors.map((s) => s.name)).toEqual(["Industriels", "Énergie"]);
  });

  it("chiffres provisoires : décompte calculé sur les cours publiés", () => {
    const d = buildDailyReport(dailyInput({ session: null }))!;
    expect(d).toMatchObject({ provisional: true, bocNumber: null, up: 2, down: 2, flat: 1, listed: 6, capitalisation: null });
    expect(d.tradedValue).toBe(5e6 + 4e6 + 9e8);
  });

  it("aucune cotation : pas de bilan", () => {
    expect(buildDailyReport(dailyInput({ prices: [] }))).toBeNull();
  });

  it("rédige un résumé à partir des seuls chiffres, accords compris", () => {
    const d = buildDailyReport(dailyInput())!;
    const text = dailySummary(d).replace(/\u00a0/g, " ");
    expect(text).toContain("le BRVM Composite progresse de 0,59 % à 479,35 points");
    expect(text).toContain("Sur 46 titres, 19 ont progressé, 20 ont reculé et 7 sont restés stables.");
    expect(text).toContain("Société AAA (AAA) signe la plus forte hausse");
    expect(text).toContain("accuse le plus fort recul");
    expect(text).toContain("Bulletin Officiel de la Cote n° 244");
    const lonely = dailySummary({ ...d, up: 1, down: 0, flat: 0 });
    expect(lonely.replace(/\u00a0/g, " ")).toContain("Sur 1 titre, 1 a progressé, aucun n'a reculé et aucun n'est resté stable.");
    expect(reportNotificationBody(d)).toMatch(/^BRVM Composite \+0,59 %\. 19 hausses, 20 baisses\. En tête : AAA \+7,50 %\./);
  });

  it("légende courte à publier avec l'image : date, accroche, lien, sans le détail des chiffres", () => {
    const d = buildDailyReport(dailyInput())!;
    const url = "https://www.brvmpilot.com/partage/bilan/seance-2026-12-22";
    expect(reportHeadline(d).replace(/\u00a0/g, " ")).toBe("BRVM Composite +0,59 % · 19 en hausse · 7 stables · 20 en baisse");
    expect(reportCaption(d, url).replace(/\u00a0/g, " ")).toBe(
      [
        "📊 Bilan de la séance · Mardi 22 décembre 2026",
        "BRVM Composite +0,59 % · 19 en hausse · 7 stables · 20 en baisse",
        "",
        `Toute la séance sur BRVM PILOT → ${url}`,
        "",
        "BRVM PILOT — Comprendre les marchés, maîtriser ses investissements.",
      ].join("\n"),
    );
    const provisional = buildDailyReport(dailyInput({ session: null }))!;
    expect(reportCaption(provisional, url).split("\n")[0]).toBe("📊 Bilan de la séance · Mardi 22 décembre 2026 (chiffres provisoires)");
    expect(reportHeadline({ ...d, flat: 1 })).toContain("1 stable ·");
  });
});

/** Mois de test : 3 titres, référence au 30 novembre, séance du 3 décembre absente des données. */
function monthInput(): MonthlyInput {
  const row = (security_id: string, price_date: string, close: number, previous_close: number) => ({
    security_id,
    symbol: security_id.toUpperCase(),
    name: `Société ${security_id.toUpperCase()}`,
    price_date,
    close,
    previous_close,
    volume: 10,
    traded_value: 1_000_000,
  });
  return {
    month: "2026-12",
    sessions: [
      { session_date: "2026-12-01", boc_number: 229, traded_value: 2e9, volume: 1e5, capitalisation: 18e12 },
      { session_date: "2026-12-02", boc_number: 230, traded_value: 3e9, volume: 2e5, capitalisation: 18.2e12 },
      { session_date: "2026-12-04", boc_number: 232, traded_value: 1e9, volume: 1e5, capitalisation: 18.9e12 },
    ],
    previousCapitalisation: 18e12,
    prices: [
      ...["a", "b", "c", "d", "e"].flatMap((id) => [row(id, "2026-12-01", 1000, 1000), row(id, "2026-12-02", 1000, 1000), row(id, "2026-12-04", 1000, 1050)]),
      // Fractionnement de F (10 pour 1) le 2 décembre : 20 000 → 2 100 n'est pas une baisse de 90 %
      row("f", "2026-12-01", 20000, 20000),
      row("f", "2026-12-02", 2050, 2000),
      row("f", "2026-12-04", 2100, 2100),
    ],
    referenceCloses: Object.fromEntries(["a", "b", "c", "d", "e", "f"].map((id) => [id, { close: id === "f" ? 20000 : id === "a" ? 800 : 1000, date: "2026-11-30" }])),
    splits: [{ security_id: "f", split_date: "2026-12-02", new_shares: 10, old_shares: 1 }],
    indices: [{ code: "BRVM_COMPOSITE", name: "BRVM Composite", position: 1, endValue: 475.96, referenceValue: 456.06 }],
    news: [],
  };
}

describe("bilan du mois", () => {
  it("variation mensuelle par rapport au dernier cours du mois précédent, fractionnement compris", () => {
    const moves = monthlyMoves(monthInput());
    expect(moves.find((m) => m.symbol === "A")!.changePct).toBe(25);
    expect(moves.find((m) => m.symbol === "F")!.changePct).toBe(5);
    expect(moves.find((m) => m.symbol === "B")!.changePct).toBe(0);
  });

  it("repère une séance absente des données (cours de veille différent), pas un jour férié", () => {
    expect(missingSessions(monthInput())).toEqual([{ after: "2026-12-02", before: "2026-12-04", date: "2026-12-03" }]);
    const holiday = monthInput();
    holiday.prices = holiday.prices.map((p) => (p.price_date === "2026-12-04" ? { ...p, previous_close: p.security_id === "f" ? 2050 : 1000 } : p));
    expect(missingSessions(holiday)).toEqual([]);
  });

  it("assemble le bilan : top, flop, indices, capitalisation et séance manquante signalée", () => {
    const d = buildMonthlyReport(monthInput())!;
    expect(d).toMatchObject({ month: "2026-12", sessions: 4, missingSessions: 1, missingDates: ["2026-12-03"], provisional: false, up: 2, down: 0, flat: 4 });
    expect(d.gainers.map((m) => m.symbol)).toEqual(["A", "F"]);
    expect(d.indices[0].changePct).toBe(4.36);
    expect(d.capitalisationChangePct).toBe(5);
    expect(d.tradedValue).toBe(6e9);
    const text = monthlyFallbackSummary(d);
    expect(text).toContain("4 séances, du 1er au 4 décembre");
    expect(text).toContain("hors la séance du 3 décembre, dont le Bulletin Officiel de la Cote n'a pas été publié");
    expect(text).toContain("le BRVM Composite gagne 4,36");
  });
});

const candidates: NewsCandidate[] = [
  { id: "n1", date: "2026-12-18", title: "Première cotation : TPTG 6,50 % 2026-2031", issuer: null, docType: "avis_brvm" },
  { id: "n2", date: "2026-12-18", title: "Résultat de première cotation : TPBF 6,60 % 2026-2031", issuer: null, docType: "avis_brvm" },
  { id: "n3", date: "2026-12-18", title: "SICOR CI : Avis de convocation - Assemblée Générale Ordinaire", issuer: "SICOR", docType: "convocation_ag" },
  { id: "n4", date: "2026-12-18", title: "Transaction Sur Dossier", issuer: null, docType: "avis_brvm" },
  { id: "n5", date: "2026-12-01", title: "Communiqué - Déclaration de franchissement de seuil UNILEVER CI - SDTM", issuer: "UNILEVER CI", docType: "communique" },
  { id: "n6", date: "2026-12-01", title: "Communiqué - Déclaration de franchissement de seuil UNILEVER CI - AMBITION", issuer: "UNILEVER CI", docType: "communique" },
  { id: "n7", date: "2026-12-08", title: "SONATEL SN : Communiqué de Presse", issuer: "SONATEL", docType: "communique" },
];

describe("faits marquants", () => {
  it("choisit des publications variées, sans avis de service", () => {
    const picked = pickHighlights(candidates);
    expect(picked.map((n) => n.id)).toEqual(["n1", "n3", "n7"]);
  });
});

describe("texte du mois rédigé par l'IA", () => {
  const data = { ...buildMonthlyReport(monthInput())!, news: [] };
  const facts = monthlyFacts(data, candidates);
  const summary = [
    "Décembre 2026 a été un mois de progression pour la BRVM. Sur 4 séances, le BRVM Composite gagne 4,36 % et termine à 475,96 points, porté par une majorité de titres en hausse ou stables sur la période.",
    "En tête du palmarès, Société A affiche +25,00 % sur le mois, devant Société F à +5,00 %. Aucune valeur ne termine le mois en baisse, et quatre titres restent stables par rapport à la fin novembre.",
    "Les échanges cumulés atteignent 6,00 milliards de FCFA, hors la séance du 3 décembre dont le Bulletin Officiel de la Cote n'a pas été publié. La capitalisation des actions termine le mois à 18 900 milliards de FCFA, soit +5,00 % sur le mois.",
    "Côté publications, le mois a été marqué par l'admission de nouveaux emprunts obligataires de l'État togolais et par la convocation de l'assemblée générale de SICOR CI.",
  ].join("\n\n");
  const reply = (over: Record<string, unknown> = {}) =>
    JSON.stringify({
      titre: "Décembre 2026 : la BRVM termine le mois en nette hausse",
      resume: summary,
      faits_marquants: [
        { id: "n1", libelle: "Première cotation d'emprunts de l'État togolais" },
        { id: "n3", libelle: "SICOR CI convoque son assemblée générale ordinaire" },
      ],
      ...over,
    });

  it("accepte un texte fidèle aux données et garde les publications existantes", () => {
    const parsed = parseMonthlyAiText(`Voici : ${reply()}`, facts, candidates);
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.highlights.map((h) => h.id)).toEqual(["n1", "n3"]);
    expect(parsed.highlights[0].date).toBe("2026-12-18");
  });

  it("refuse un nombre absent des données", () => {
    const parsed = parseMonthlyAiText(reply({ resume: summary.replace("+25,00 %", "+27,40 %") }), facts, candidates);
    expect(parsed).toEqual({ error: expect.stringContaining("27,40") });
  });

  it("refuse un conseil d'investissement, une publication inventée ou un JSON illisible", () => {
    expect(parseMonthlyAiText(reply({ resume: `${summary}\n\nNous vous conseillons de profiter de cette dynamique.` }), facts, candidates)).toEqual({ error: "formulation de conseil" });
    expect(parseMonthlyAiText(reply({ faits_marquants: [{ id: "inconnu", libelle: "Une publication qui n'existe pas" }] }), facts, candidates)).toEqual({ error: "faits marquants non reconnus" });
    expect(parseMonthlyAiText("pas de JSON", facts, candidates)).toEqual({ error: "réponse sans JSON" });
    expect(parseMonthlyAiText("{titre: oui}", facts, candidates)).toEqual({ error: "JSON illisible" });
  });

  it("normalise les nombres (espaces de milliers, point ou virgule)", () => {
    expect(numbersIn("18 665 milliards, 4,37 % et 1.5")).toEqual(["18665", "4,37", "1,5"]);
  });
});
