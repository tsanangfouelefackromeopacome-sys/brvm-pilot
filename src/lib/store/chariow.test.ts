import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChariowError, findPaidSale, pulseSaleSchema, purchaseCodeSchema, verifyPulseSignature } from "./chariow";

const SECRET = "whsec_test_secret";
const sign = (body: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;

describe("verifyPulseSignature", () => {
  // Corps brut tel qu'envoyé (barres obliques échappées, accents) : jamais re-sérialisé
  const body = '{"event":"successful.sale","product":{"url":"https:\\/\\/boutique.test\\/prd_x","name":"Épargne"}}';

  it("accepte une signature valide du corps brut", () => {
    expect(verifyPulseSignature(body, sign(body), SECRET)).toBe(true);
  });

  it("refuse un corps modifié, un autre secret ou un en-tête absent", () => {
    expect(verifyPulseSignature(JSON.stringify(JSON.parse(body)), sign(body), SECRET)).toBe(false);
    expect(verifyPulseSignature(body, sign(body, "whsec_autre"), SECRET)).toBe(false);
    expect(verifyPulseSignature(body, null, SECRET)).toBe(false);
    expect(verifyPulseSignature(body, sign(body).replace("sha256=", ""), SECRET)).toBe(false);
    expect(verifyPulseSignature(body, "sha256=abc", SECRET)).toBe(false);
  });
});

describe("purchaseCodeSchema", () => {
  it("accepte un numéro de commande et refuse les caractères inattendus", () => {
    expect(purchaseCodeSchema.parse("  sal_abc123  ")).toBe("sal_abc123");
    expect(purchaseCodeSchema.safeParse("sal_<script>").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("ab").success).toBe(false);
  });
});

describe("pulseSaleSchema", () => {
  it("lit une notification de vente", () => {
    const parsed = pulseSaleSchema.parse({
      event: "successful.sale",
      sale: { id: "sal_xyz789abc", status: "completed", amount: { value: 5000, currency: "XOF", formatted: "5 000 F" }, completed_at: "2026-12-10T10:32:00+00:00" },
      product: { id: "prd_zdl29x", name: "E-book" },
      customer: { email: "client@exemple.test" },
    });
    expect(parsed.sale.amount?.value).toBe(5000);
    expect(parsed.product.id).toBe("prd_zdl29x");
  });
});

describe("findPaidSale", () => {
  const sale = (over: Record<string, unknown> = {}) => ({
    id: "sal_abc123",
    status: "completed",
    amount: { value: 5000, currency: "xof" },
    product: { id: "prd_zdl29x" },
    customer: { email: "Client@Exemple.test" },
    payment: { transaction_id: "TX-998877" },
    completed_at: "2026-12-10T10:32:00+00:00",
    ...over,
  });
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv("CHARIOW_API_KEY", "sk_test_cle_factice");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("vérifie une vente par son numéro (sal_…) avec la clé côté serveur", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: sale() }));
    const result = await findPaidSale("sal_abc123");
    expect(result).toEqual({ id: "sal_abc123", productId: "prd_zdl29x", email: "client@exemple.test", amount: 5000, currency: "XOF", soldAt: "2026-12-10T10:32:00+00:00" });
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("https://api.chariow.com/v1/sales/sal_abc123");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_cle_factice");
  });

  it("retrouve une vente par son numéro de transaction (correspondance exacte)", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [sale({ id: "sal_autre", payment: { transaction_id: "TX-99887" } }), sale()] }));
    expect((await findPaidSale("TX-998877")).id).toBe("sal_abc123");
    expect(fetchMock.mock.calls[0][0]).toContain("/sales?search=TX-998877");
  });

  it("refuse une commande introuvable ou non payée", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await expect(findPaidSale("sal_inconnu")).rejects.toMatchObject({ kind: "introuvable" });
    fetchMock.mockResolvedValueOnce(Response.json({ data: sale({ status: "awaiting_payment" }) }));
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "non_payee" });
    fetchMock.mockResolvedValueOnce(Response.json({ data: [sale({ payment: { transaction_id: "TX-1" } })] }));
    await expect(findPaidSale("TX-998877")).rejects.toMatchObject({ kind: "introuvable" });
  });

  it("signale une boutique indisponible ou une clé absente", async () => {
    fetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "indisponible" });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(findPaidSale("sal_abc123")).rejects.toBeInstanceOf(ChariowError);
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "non_configure" });
    vi.stubEnv("CHARIOW_API_KEY", "");
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "non_configure" });
  });
});
