import { describe, expect, it } from "vitest";
import { buildCsp, generateNonce } from "./csp";

describe("buildCsp", () => {
  it("n'autorise que les scripts portant le nonce en production", () => {
    const csp = buildCsp("abc123", { dev: false, supabaseUrl: "https://proj.supabase.co" });
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self' https://proj.supabase.co wss://proj.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
    // Vidéothèque : lecteur YouTube sans cookie et miniatures, rien d'autre
    expect(csp).toContain("frame-src https://www.youtube-nocookie.com https://player.vimeo.com;");
    expect(csp).toContain("img-src 'self' blob: data: https://i.ytimg.com https://www.brvmpilot.com https://proj.supabase.co;");
  });

  it("assouplit uniquement ce qui est nécessaire en développement", () => {
    const csp = buildCsp("n", { dev: true, supabaseUrl: "http://127.0.0.1:54321" });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws://127.0.0.1:54321");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("n'impose HTTPS que lorsque le site est servi en HTTPS", () => {
    expect(buildCsp("n", { dev: false, https: false })).not.toContain("upgrade-insecure-requests");
  });

  it("ignore une URL Supabase invalide", () => {
    expect(buildCsp("n", { dev: false, supabaseUrl: "pas une url" })).toContain("connect-src 'self';");
  });

  it("génère des nonces différents à chaque appel", () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(generateNonce()).not.toBe(a);
  });
});
