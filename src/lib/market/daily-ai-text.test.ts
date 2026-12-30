import { describe, expect, it } from "vitest";
import { dailyFacts, dailySourceLine, parseDailyAiText } from "./daily-ai-text";
import { buildDailyReport, type DailyInput } from "./reports";

const price = (
  symbol: string,
  change_pct: number | null,
  traded_value = 1_000_000,
  close = 1000,
) => ({
  symbol,
  name: `Société ${symbol}`,
  close,
  change_pct,
  volume: 100,
  traded_value,
});

const input: DailyInput = {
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
  prices: [
    price("AAAA", 7.5, 5e6),
    price("BBBB", 6.32),
    price("CCCC", -5.6),
    price("DDDD", 0),
    price("EEEE", -2, 9e8),
    price("FFFF", null),
  ],
  indices: [
    {
      code: "BRVM_COMPOSITE",
      name: "BRVM Composite",
      position: 1,
      value: 479.35,
      change_pct: 0.59,
      previous: 476.54,
    },
    {
      code: "BRVM_30",
      name: "BRVM 30",
      position: 2,
      value: 232.85,
      change_pct: null,
      previous: 231.53,
    },
    {
      code: "BRVM_INDUSTRIELS",
      name: "BRVM Industriels",
      position: 10,
      value: 176.54,
      change_pct: 2.79,
      previous: null,
    },
    {
      code: "BRVM_ENERGIE",
      name: "BRVM Énergie",
      position: 10,
      value: 152.42,
      change_pct: -1.1,
      previous: null,
    },
  ],
};
const d = buildDailyReport(input)!;
const facts = dailyFacts(d);

const good = [
  "Le BRVM Composite progresse de 0,59 % à 479,35 points, et le BRVM 30 gagne 0,57 % à 232,85 points. Côté secteurs, l'indice Industriels avance de 2,79 % tandis que l'indice Énergie recule de 1,10 %.",
  "Sur 46 titres échangés, 19 sont en hausse, 20 en baisse et 7 sont restés stables. Les échanges atteignent 1,35 milliard de FCFA pour 1 517 172 titres, et la capitalisation des actions s'établit à 18 798 milliards de FCFA (+0,59 %).",
  "Société AAAA (AAAA) signe la plus forte hausse de la séance avec +7,50 %, devant Société BBBB (BBBB), qui gagne 6,32 %. À l'inverse, Société CCCC (CCCC) cède 5,60 %. La valeur la plus échangée est Société EEEE (EEEE), avec 900 millions de FCFA, en baisse de 2,00 %.",
].join("\n\n");
const reply = (resume: string) => JSON.stringify({ resume });

describe("résumé de séance rédigé par l'IA", () => {
  it("données fournies : chiffres formatés, sans source (ajoutée par l'application)", () => {
    const f = facts.replace(/\u00a0/g, " ");
    expect(f).toContain(
      "Indice BRVM Composite : 479,35 points, variation de la séance +0,59 %",
    );
    expect(f).toContain(
      "1. Société AAAA (AAAA) : +7,50 %, cours de clôture 1 000 FCFA",
    );
    expect(f).toContain("en hausse : 19 ; en baisse : 20 ; stables : 7");
    expect(dailySourceLine(d)).toBe(
      "Source : Bulletin Officiel de la Cote n° 244 de la BRVM.",
    );
  });

  it("accepte un texte fidèle aux chiffres", () => {
    expect(parseDailyAiText(`Voici : ${reply(good)}`, d, facts)).toEqual({
      summary: good,
    });
  });

  it("refuse un sens de variation inversé, même sans signe", () => {
    expect(
      parseDailyAiText(
        reply(
          good.replace(
            "Société CCCC (CCCC) cède 5,60 %",
            "Société CCCC (CCCC) progresse de 5,60 %",
          ),
        ),
        d,
        facts,
      ),
    ).toEqual({ error: "sens de variation inversé : 5,60 %" });
    expect(
      parseDailyAiText(
        reply(good.replace("avec +7,50 %", "avec −7,50 %")),
        d,
        facts,
      ),
    ).toEqual({ error: "sens de variation inversé : 7,50 %" });
  });

  it("refuse un pourcentage attribué à une autre valeur", () => {
    expect(
      parseDailyAiText(
        reply(good.replace("qui gagne 6,32 %", "qui gagne 7,50 %")),
        d,
        facts,
      ),
    ).toMatchObject({
      error: "pourcentage attribué à une autre valeur : 7,50 %",
    });
  });

  it("refuse un décompte inexact, sans confondre l'indice BRVM 30 avec 30 titres", () => {
    expect(
      parseDailyAiText(
        reply(
          good.replace(
            "19 sont en hausse, 20 en baisse",
            "20 sont en hausse, 19 en baisse",
          ),
        ),
        d,
        facts,
      ),
    ).toMatchObject({ error: "décompte inexact : « 20 sont en hausse »" });
  });

  it("refuse un nombre absent des données, une valeur inconnue, une cause, une prévision ou un conseil", () => {
    expect(
      parseDailyAiText(reply(good.replace("479,35", "480,00")), d, facts),
    ).toEqual({ error: "nombres absents des données : 480,00" });
    expect(
      parseDailyAiText(
        reply(good.replace("Société EEEE (EEEE)", "Société ZZZZ (ZZZZ)")),
        d,
        facts,
      ),
    ).toEqual({ error: "valeur absente des données : ZZZZ" });
    expect(
      parseDailyAiText(
        reply(
          good.replace(
            "signe la plus forte hausse",
            "portée par ses résultats, signe la plus forte hausse",
          ),
        ),
        d,
        facts,
      ),
    ).toEqual({ error: "explication de cause (interdite)" });
    expect(
      parseDailyAiText(
        reply(`${good} La tendance devrait se poursuivre.`),
        d,
        facts,
      ),
    ).toEqual({ error: "prévision (interdite)" });
    expect(
      parseDailyAiText(reply(`${good} Il faut acheter maintenant.`), d, facts),
    ).toEqual({ error: "formulation de conseil" });
    expect(parseDailyAiText("pas de JSON", d, facts)).toEqual({
      error: "réponse sans JSON",
    });
  });

  it("accepte le nom d'une société écrit en capitales dans les données (SODECI), refuse un code inconnu", () => {
    const caps = buildDailyReport({
      ...input,
      prices: input.prices.map((p) => (p.symbol === "CCCC" ? { ...p, name: "SODECI" } : p)),
    })!;
    const capsFacts = dailyFacts(caps);
    const text = good.replace("Société CCCC (CCCC) cède 5,60 %", "SODECI (CCCC) cède 5,60 %");
    expect(parseDailyAiText(reply(text), caps, capsFacts)).toEqual({ summary: text });
    expect(
      parseDailyAiText(reply(text.replace("SODECI (CCCC)", "NSIA (CCCC)")), caps, capsFacts),
    ).toEqual({ error: "valeur absente des données : NSIA" });
  });

  it("chiffres provisoires : les actions sans échange comptent parmi les stables, le total n'est pas celui des titres échangés", () => {
    const prov = { ...d, provisional: true, traded: 45, up: 17, down: 19, flat: 12 };
    const f = dailyFacts(prov);
    expect(f).toContain("Actions cotées : 48 (dont 45 échangées) ; en hausse : 17 ; en baisse : 19 ; stables, échangées ou non : 12");
    expect(f).not.toContain("Titres échangés : 48");
  });
});
