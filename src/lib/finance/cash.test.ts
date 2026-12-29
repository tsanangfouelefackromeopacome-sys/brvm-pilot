import { describe, expect, it } from "vitest";
import { cashSummary, sumCash } from "./cash";

describe("solde d'espèces du compte titres", () => {
  it("sans solde de départ : dépôts − retraits − frais − achats frais compris + ventes nettes + dividendes nets, depuis le premier mouvement", () => {
    const s = cashSummary(
      [
        { kind: "depot", date: "2026-01-05", amount: 1_000_000 },
        { kind: "retrait", date: "2026-06-01", amount: 100_000 },
        { kind: "frais", date: "2026-12-31", amount: 11_800 },
      ],
      [
        // Avant le premier mouvement : non comptée
        {
          side: "achat",
          date: "2025-03-03",
          quantity: 5,
          unitPrice: 20_000,
          fees: 1_200,
        },
        // 30 × 25 800 = 774 000 + 9 288 de frais = 783 288
        {
          side: "achat",
          date: "2026-01-06",
          quantity: 30,
          unitPrice: 25_800,
          fees: 9_288,
        },
        // 10 × 2 950,5 = 29 505 − 354,06 = 29 150,94
        {
          side: "vente",
          date: "2026-09-10",
          quantity: 10,
          unitPrice: 2_950.5,
          fees: 354.06,
        },
      ],
      [{ date: "2026-05-20", net: 47_034 }],
    );
    expect(s).toEqual({
      start: { date: "2026-01-05", kind: "premier_mouvement", amount: 0 },
      deposits: 1_000_000,
      withdrawals: 100_000,
      accountFees: 11_800,
      buys: 783_288,
      sells: 29_150.94,
      dividends: 47_034,
      balance: 181_096.94,
      ignored: 1,
      firstNegative: null,
    });
  });

  it("avec un solde de départ : seules les opérations des jours suivants sont comptées", () => {
    const s = cashSummary(
      [
        { kind: "depot", date: "2026-03-01", amount: 900_000 },
        { kind: "solde_depart", date: "2026-12-15", amount: 250_000 },
        { kind: "depot", date: "2026-12-20", amount: 100_000 },
      ],
      [
        {
          side: "achat",
          date: "2026-12-15",
          quantity: 10,
          unitPrice: 4_000,
          fees: 480,
        },
        {
          side: "achat",
          date: "2026-12-22",
          quantity: 50,
          unitPrice: 4_000,
          fees: 2_400,
        },
      ],
      [{ date: "2026-06-30", net: 12_000 }],
    );
    expect(s).toMatchObject({
      start: { date: "2026-12-15", kind: "solde_depart", amount: 250_000 },
      deposits: 100_000,
      buys: 202_400,
      dividends: 0,
      balance: 147_600,
      ignored: 3,
    });
  });

  it("signale le premier jour où le solde passe sous zéro, en additionnant d'abord la journée", () => {
    const s = cashSummary(
      [
        { kind: "depot", date: "2026-02-01", amount: 500_000 },
        { kind: "depot", date: "2026-03-02", amount: 200_000 },
      ],
      [
        // Achat et vente le même jour : pas d'alerte si le total de la journée reste positif
        {
          side: "achat",
          date: "2026-02-03",
          quantity: 100,
          unitPrice: 5_000,
          fees: 6_000,
        },
        {
          side: "vente",
          date: "2026-02-03",
          quantity: 10,
          unitPrice: 5_000,
          fees: 600,
        },
        {
          side: "achat",
          date: "2026-03-01",
          quantity: 20,
          unitPrice: 5_000,
          fees: 1_200,
        },
      ],
      [],
    )!;
    expect(s.firstNegative).toEqual({ date: "2026-03-01", balance: -57_800 });
    expect(s.balance).toBe(142_200);
    expect(sumCash([s, s]).balance).toBe(284_400);
  });

  it("aucun mouvement : suivi non commencé", () => {
    expect(
      cashSummary(
        [],
        [
          {
            side: "achat",
            date: "2026-01-02",
            quantity: 1,
            unitPrice: 1000,
            fees: 0,
          },
        ],
        [],
      ),
    ).toBeNull();
  });
});
