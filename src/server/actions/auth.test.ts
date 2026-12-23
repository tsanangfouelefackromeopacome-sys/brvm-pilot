import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});

vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signUp } }) }));
vi.mock("@/lib/rate-limit", () => ({
  clientKey: async () => "test",
  rateLimit: () => ({ ok: true, retryAfterSec: 0 }),
  resetRateLimit: () => {},
}));

const { signUpAction } = await import("./auth");

const input = {
  fullName: "Membre Test",
  email: "membre@exemple.test",
  password: "Inscription2026",
  confirmPassword: "Inscription2026",
  acceptTerms: true,
};

describe("signUpAction", () => {
  const previous = process.env.AUTH_EMAILS;
  beforeEach(() => {
    signUp.mockReset();
    redirect.mockClear();
  });
  afterEach(() => {
    process.env.AUTH_EMAILS = previous;
  });

  for (const mode of ["actifs", "desactives"] as const) {
    it(`ouvre l'accès tout de suite quand Supabase donne une session (e-mails ${mode})`, async () => {
      process.env.AUTH_EMAILS = mode;
      signUp.mockResolvedValue({ data: { session: { access_token: "x" }, user: { id: "u" } }, error: null });
      await expect(signUpAction(input)).rejects.toThrow("REDIRECT:/bienvenue");
    });
  }

  it("compte existant avec e-mails actifs : renvoie vers « Mot de passe oublié », sans faux e-mail envoyé", async () => {
    process.env.AUTH_EMAILS = "actifs";
    signUp.mockResolvedValue({ data: { session: null, user: null }, error: { code: "user_already_exists" } });
    const res = await signUpAction(input);
    expect(res.ok).toBe(false);
    expect(res.ok ? "" : res.error).toMatch(/Mot de passe oublié/);
  });

  it("compte existant sans e-mails : renvoie vers la page Contact", async () => {
    process.env.AUTH_EMAILS = "desactives";
    signUp.mockResolvedValue({ data: { session: null, user: null }, error: { code: "email_exists" } });
    const res = await signUpAction(input);
    expect(res.ok ? "" : res.error).toMatch(/page Contact/);
  });

  it("confirmation demandée par Supabase : annonce l'e-mail seulement si les e-mails sont actifs", async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { id: "u" } }, error: null });
    process.env.AUTH_EMAILS = "actifs";
    expect(await signUpAction(input)).toMatchObject({ ok: true, message: expect.stringMatching(/e-mail de confirmation/) });
    process.env.AUTH_EMAILS = "desactives";
    expect(await signUpAction(input)).toMatchObject({ ok: true, message: "Vous pouvez maintenant vous connecter." });
  });
});
