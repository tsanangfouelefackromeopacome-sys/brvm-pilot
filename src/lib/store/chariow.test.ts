import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChariowError, chariowProductIdFromUrl, checkChariowKey, extractPulseSale, findPaidSale, listPaidSales, payloadShape, purchaseCodeKey, purchaseCodeSchema, saleIdCandidates, verifyPulseSignature } from "./chariow";

const SECRET = "whsec_test_secret";
const sign = (body: string, secret = SECRET) => `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;

describe("chariowProductIdFromUrl", () => {
  it("lit l'identifiant du produit dans le lien de la boutique", () => {
    expect(chariowProductIdFromUrl("https://digitalagency.mychariow.shop/prd_zdl29x")).toBe("prd_zdl29x");
    expect(chariowProductIdFromUrl("https://digitalagency.mychariow.shop/prd_Ab12cd/?ref=app")).toBe("prd_Ab12cd");
  });
  it("renvoie null sans identifiant de produit", () => {
    expect(chariowProductIdFromUrl("https://digitalagency.mychariow.shop/")).toBeNull();
    expect(chariowProductIdFromUrl("https://exemple.com/prd_x")).toBeNull();
  });
});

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

  it("accepte le numéro tel que l'e-mail de la boutique l'affiche (majuscules, sans séparateur)", () => {
    expect(purchaseCodeSchema.parse("SALEGRBG5BJSCQ")).toBe("SALEGRBG5BJSCQ");
    expect(purchaseCodeSchema.parse(" sal-egrbg 5bjscq ")).toBe("SALEGRBG5BJSCQ");
    expect(purchaseCodeKey("sal_egrbg5bjscq")).toBe(purchaseCodeKey("SALEGRBG5BJSCQ"));
  });

  it("refuse tout autre code (numéro de transaction, caractères inattendus)", () => {
    expect(purchaseCodeSchema.safeParse("TX-998877").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("CI241211.1530.A12345").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("sal_<script>").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("sal_").success).toBe(false);
    expect(purchaseCodeSchema.safeParse("SAL12").success).toBe(false);
  });

  it("déduit les identifiants possibles pour l'API", () => {
    expect(saleIdCandidates("sal_AbC123")).toEqual(["sal_AbC123"]);
    expect(saleIdCandidates("SALEGRBG5BJSCQ")).toEqual(["sal_egrbg5bjscq", "sal_EGRBG5BJSCQ"]);
  });
});

describe("extractPulseSale", () => {
  it("lit une notification de vente au format documenté", () => {
    const sale = extractPulseSale({
      event: "successful.sale",
      sale: { id: "sal_xyz789abc", status: "completed", amount: { value: 5000, currency: "XOF", formatted: "5 000 F" }, completed_at: "2026-12-10T10:32:00+00:00" },
      product: { id: "prd_zdl29x", name: "E-book" },
      customer: { email: "Client@Exemple.test" },
    });
    expect(sale).toEqual({ id: "sal_xyz789abc", productId: "prd_zdl29x", email: "client@exemple.test", amount: 5000, currency: "XOF", soldAt: "2026-12-10T10:32:00.000Z", status: "completed" });
  });

  it("tolère les variantes : vente dans « data », produits en liste, montant en texte, date en objet", () => {
    const sale = extractPulseSale({
      event: "successful.sale",
      data: { sale: { id: "sal_AbC-123_x", status: { value: "Completed" }, amount: { value: "5 000", currency: "xof" }, created_at: { date: "2026-12-10 10:32:00" }, items: [{ product: { id: "prd_m9s4lf" } }] } },
      customer: null,
    });
    expect(sale).toMatchObject({ id: "sal_AbC-123_x", productId: "prd_m9s4lf", email: null, amount: 5000, currency: "XOF", status: "completed" });
    expect(sale?.soldAt).toMatch(/^2026-12-10T/);
  });

  it("ne reconnaît pas un contenu sans vente", () => {
    expect(extractPulseSale(null)).toBeNull();
    expect(extractPulseSale({ event: "successful.sale" })).toBeNull();
    expect(extractPulseSale({ sale: { id: "<script>" }, product: { id: "prd_x1" } })).toBeNull();
    expect(extractPulseSale({ sale: { id: "sal_abc" } })?.productId).toBeNull();
  });

  it("décrit un contenu non reconnu sans aucune valeur personnelle", () => {
    const shape = payloadShape({ event: "successful.sale", sale: { id: "sal_secret123", amount: { value: 5000 } }, customer: { email: "client@exemple.test", name: "Awa" }, items: [{ id: "prd_x" }] });
    expect(shape).toContain('event:"successful.sale"');
    expect(shape).toContain("id:sal_…(13)");
    expect(shape).toContain("email:texte");
    expect(shape).not.toContain("client@");
    expect(shape).not.toContain("Awa");
    expect(shape).not.toContain("secret123");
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

  it("retrouve une vente saisie au format de l'e-mail (SAL… en majuscules)", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: sale({ id: "sal_abc123" }) }));
    expect((await findPaidSale("SALABC123")).id).toBe("sal_abc123");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.chariow.com/v1/sales/sal_abc123");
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

describe("listPaidSales", () => {
  const sale = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    status: "completed",
    amount: { value: 1500, currency: "xaf" },
    product: { id: "prd_84ej17" },
    customer: { email: `${id}@exemple.test` },
    completed_at: "2026-12-01T09:00:00+00:00",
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

  it("lit toutes les pages et ne garde que les ventes payées avec un produit", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ data: [sale("sal_a1"), sale("sal_a2", { status: "awaiting_payment" }), sale("sal_a3", { product: null })], meta: { current_page: 1, last_page: 2 } }))
      .mockResolvedValueOnce(Response.json({ data: [sale("sal_b1", { status: "settled" }), { id: "??", status: "completed" }], meta: { current_page: 2, last_page: 2 } }));
    const res = await listPaidSales({ perPage: 3 });
    expect(res.sales.map((s) => s.id)).toEqual(["sal_a1", "sal_b1"]);
    expect(res).toMatchObject({ read: 5, truncated: false });
    expect(res.sales[0]).toEqual({ id: "sal_a1", productId: "prd_84ej17", email: "sal_a1@exemple.test", amount: 1500, currency: "XAF", soldAt: "2026-12-01T09:00:00+00:00" });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["https://api.chariow.com/v1/sales?per_page=3&page=1", "https://api.chariow.com/v1/sales?per_page=3&page=2"]);
  });

  it("s'arrête sans lien « page suivante », ou sur une page incomplète", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [sale("sal_c1")], links: { next: null } }));
    expect((await listPaidSales({ perPage: 1 })).sales).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(Response.json({ data: [sale("sal_d1")] }));
    expect((await listPaidSales({ perPage: 2 })).sales).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("signale une lecture limitée au nombre de pages prévu", async () => {
    fetchMock.mockImplementation(async () => Response.json({ data: [sale(`sal_e${Math.random().toString(36).slice(2, 8)}`)], links: { next: "https://api.chariow.com/v1/sales?page=suivante" } }));
    const res = await listPaidSales({ perPage: 1, maxPages: 3 });
    expect(res).toMatchObject({ read: 3, truncated: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("s'arrête quand la durée prévue est dépassée", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    fetchMock.mockImplementation(async () => {
      vi.advanceTimersByTime(10_000);
      return Response.json({ data: [sale("sal_f1")], links: { next: "https://api.chariow.com/v1/sales?page=suivante" } });
    });
    const res = await listPaidSales({ perPage: 1, budgetMs: 25_000 });
    vi.useRealTimers();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.truncated).toBe(true);
  });

  it("refus de la boutique ou réponse inattendue : erreur explicite", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    fetchMock.mockResolvedValueOnce(new Response("<html>Just a moment...</html>", { status: 403, headers: { "content-type": "text/html", server: "cloudflare", "cf-mitigated": "challenge" } }));
    await expect(listPaidSales()).rejects.toMatchObject({ kind: "non_configure", httpStatus: 403, refusal: { detail: expect.stringContaining("blocage challenge") } });
    fetchMock.mockResolvedValueOnce(Response.json({ ventes: [] }));
    await expect(listPaidSales()).rejects.toMatchObject({ kind: "indisponible" });
  });
});
