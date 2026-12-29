import { describe, expect, it } from "vitest";
import { backtest, type BacktestInput, type BacktestPrice } from "./backtest";

const p = (
  date: string,
  close: number,
  extra: Partial<BacktestPrice> = {},
): BacktestPrice => ({ date, close, volume: 100, suspended: false, ...extra });
const base: BacktestInput = {
  amount: 100_000,
  date: "2025-01-07",
  buyFeesPct: 0,
  sellFeesPct: 0,
  history: [],
  splits: [],
  dividends: [],
};
const run = (input: Partial<BacktestInput>) => {
  const out = backtest({ ...base, ...input });
  if (!out.ok) throw new Error(out.error);
  return out.result;
};

describe("Si j'avais investi…", () => {
  it("achète au cours de clôture, en actions entières, et annualise au-delà d'un an", () => {
    const r = run({
      history: [
        p("2025-01-07", 1000),
        p("2025-06-02", 1200),
        p("2026-01-08", 1500),
      ],
    });
    expect(r).toMatchObject({
      buyDate: "2025-01-07",
      sharesBought: 100,
      cost: 100_000,
      value: 150_000,
      gain: 50_000,
      returnPct: 50,
      days: 366,
      priceChangePct: 50,
    });
    expect(r.annualizedPct).toBeCloseTo(
      (Math.pow(1.5, 365 / 366) - 1) * 100,
      2,
    );
  });

  it("compte les frais d'achat et de vente, et garde le reliquat", () => {
    const r = run({
      buyFeesPct: 1,
      sellFeesPct: 1,
      history: [p("2025-01-07", 1000), p("2025-03-03", 1000)],
    });
    expect(r).toMatchObject({
      sharesBought: 99,
      grossCost: 99_000,
      buyFees: 990,
      cost: 99_990,
      leftover: 10,
      value: 99_000,
      saleFees: 990,
      netValue: 98_010,
      gain: -1980,
    });
    expect(r.annualizedPct).toBeNull();
  });

  it("suit un fractionnement et compte le dividende net sur les actions détenues avant", () => {
    const r = run({
      date: "2026-05-04",
      history: [
        p("2026-05-04", 25_000),
        p("2026-10-23", 46_000),
        p("2026-10-26", 4_600),
        p("2026-12-24", 4_000),
      ],
      splits: [{ date: "2026-10-26", newShares: 10, oldShares: 1 }],
      dividends: [
        {
          fiscalYear: 2025,
          exDate: "2026-05-20",
          paymentDate: "2026-05-26",
          gross: null,
          net: 1740,
          ratePct: null,
        },
      ],
    });
    expect(r).toMatchObject({
      sharesBought: 4,
      sharesNow: 40,
      value: 160_000,
      receivedTotal: 6960,
      gain: 66_960,
      priceChangePct: 60,
      splitsLabel: "10 pour 1 le 26/10/2026",
    });
    expect(r.received[0]).toMatchObject({
      shares: 4,
      netPerShare: 1740,
      amount: 6960,
    });
  });

  it("ne compte que les dividendes détachés après l'achat, et sépare ceux qui restent à payer", () => {
    const r = run({
      history: [p("2025-01-07", 1000), p("2025-12-31", 1000)],
      dividends: [
        {
          fiscalYear: 2023,
          exDate: "2025-01-07",
          paymentDate: "2025-01-15",
          gross: null,
          net: 50,
          ratePct: null,
        },
        {
          fiscalYear: 2024,
          exDate: "2025-06-02",
          paymentDate: "2025-06-10",
          gross: 100,
          net: null,
          ratePct: 10,
        },
        {
          fiscalYear: 2025,
          exDate: "2025-12-20",
          paymentDate: "2026-01-10",
          gross: null,
          net: 30,
          ratePct: null,
        },
        {
          fiscalYear: 2022,
          exDate: "2025-07-01",
          paymentDate: "2025-07-10",
          gross: 8,
          net: null,
          ratePct: null,
        },
      ],
    });
    expect(r.received).toEqual([
      {
        fiscalYear: 2024,
        exDate: "2025-06-02",
        paymentDate: "2025-06-10",
        netPerShare: 90,
        shares: 100,
        amount: 9000,
      },
    ]);
    expect(r.pending.map((d) => d.fiscalYear)).toEqual([2025]);
    expect(r.excluded).toEqual([
      { fiscalYear: 2022, reason: "montant net non publié" },
    ]);
    expect(r.gain).toBe(9000);
  });

  it("saute une séance où la cotation est suspendue et signale un jour sans échange", () => {
    const r = run({
      history: [
        p("2025-01-07", 1000, { suspended: true }),
        p("2025-01-08", 1000, { volume: 0 }),
        p("2025-02-03", 1100),
      ],
    });
    expect(r.buyDate).toBe("2025-01-08");
    expect(r.buyDayNoTrade).toBe(true);
  });

  it("refuse une date antérieure à l'historique ou un montant trop faible", () => {
    const history = [p("2025-01-07", 1000), p("2025-02-03", 1100)];
    expect(backtest({ ...base, history, date: "2024-12-31" })).toMatchObject({
      ok: false,
    });
    const tooSmall = backtest({ ...base, history, amount: 500 });
    expect(tooSmall.ok).toBe(false);
    expect(!tooSmall.ok && tooSmall.error.replace(/\s/g, " ")).toBe(
      "Montant insuffisant : une action coûtait 1 000 FCFA ce jour-là, frais compris.",
    );
  });
});
