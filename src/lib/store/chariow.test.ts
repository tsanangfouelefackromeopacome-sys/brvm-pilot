import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChariowError, checkChariowKey, findPaidSale, pulseSaleSchema, purchaseCodeSchema, verifyPulseSignature } from "./chariow";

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
  it("accepte un numéro de commande sal_… et normalise sa saisie", () => {
    expect(purchaseCodeSchema.parse("  sal_abc123  ")).toBe("sal_abc123");
    expect(purchaseCodeSchema.parse("SAL_abc123")).toBe("sal_abc123");
    expect(purchaseCodeSchema.parse("sal_ abc 123")).toBe("sal_abc123");
  });

  it("refuse tout autre code (numéro de transaction, caractères inattendus)", () => {
    expect(purchaseCodeSchema.safeParse("TX-998877").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("CI241211.1530.A12345").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("sal_<script>").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("sal_").success).toBe(false);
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

  it("refuse une commande introuvable ou non payée", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await expect(findPaidSale("sal_inconnu")).rejects.toMatchObject({ kind: "introuvable" });
    fetchMock.mockResolvedValueOnce(Response.json({ data: sale({ status: "awaiting_payment" }) }));
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "non_payee" });
    // Réponse pour une autre commande : refusée
    fetchMock.mockResolvedValueOnce(Response.json({ data: sale({ id: "sal_autre" }) }));
    await expect(findPaidSale("sal_abc123")).rejects.toMatchObject({ kind: "introuvable" });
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

  it("teste la clé API sans lire de données de vente", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [], pagination: {} }));
    expect(await checkChariowKey()).toEqual({ status: "ok" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.chariow.com/v1/sales?per_page=1");
    fetchMock.mockResolvedValueOnce(Response.json({ message: "Invalid API key. Please check again.", errors: [] }, { status: 401 }));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await checkChariowKey()).toEqual({ status: "inconnue", refusal: { missingScopes: [], message: "Invalid API key. Please check again." } });
    // 403 : la boutique liste les permissions manquantes
    fetchMock.mockResolvedValueOnce(
      Response.json({ message: "This credential is missing the required scope: sales.read.", data: [], errors: { scopes: ["sales.read", "<script>"] } }, { status: 403 }),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await checkChariowKey()).toEqual({
      status: "sans_permission",
      refusal: { missingScopes: ["sales.read"], message: "This credential is missing the required scope: sales.read." },
    });
    // 403 sans explication lisible
    // 403 d'un pare-feu (page HTML) : détail technique lisible, sans balises ni clé
    fetchMock.mockResolvedValueOnce(
      new Response("<html><head><style>p{}</style></head><body><h1>Sorry, you have been blocked</h1> sk_secret123</body></html>", {
        status: 403,
        headers: { "content-type": "text/html; charset=UTF-8", server: "cloudflare" },
      }),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect(await checkChariowKey()).toEqual({
      status: "sans_permission",
      refusal: { missingScopes: [], message: null, detail: "HTTP 403 · text/html · serveur cloudflare · Sorry, you have been blocked sk_…" },
    });
    expect(fetchMock.mock.lastCall?.[1]?.headers).toMatchObject({ "User-Agent": expect.stringContaining("BRVM-PILOT") });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await checkChariowKey()).toEqual({ status: "injoignable" });
    vi.stubEnv("CHARIOW_API_KEY", "");
    expect(await checkChariowKey()).toEqual({ status: "absente" });
  });
});
