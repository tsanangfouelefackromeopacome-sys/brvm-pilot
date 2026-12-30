import { afterEach, describe, expect, it, vi } from "vitest";
import { emailSiteUrl, publicSiteUrl } from "./site";

describe("adresse du site dans les e-mails", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("montre toujours le site officiel, jamais une adresse de test", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.brvmpilot.com/");
    expect(emailSiteUrl()).toBe("https://www.brvmpilot.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3100");
    expect(emailSiteUrl()).toBe("https://www.brvmpilot.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://brvm-pilot-git-test.vercel.app");
    expect(emailSiteUrl()).toBe("https://www.brvmpilot.com");
  });

  it("légendes et images partagées : jamais « localhost », toujours www.brvmpilot.com", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3100");
    expect(publicSiteUrl("/partage/bilan/seance-2026-12-30")).toBe("https://www.brvmpilot.com/partage/bilan/seance-2026-12-30");
    expect(new URL(publicSiteUrl()).host).toBe("www.brvmpilot.com");
  });
});
