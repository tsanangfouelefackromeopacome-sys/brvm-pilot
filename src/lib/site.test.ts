import { afterEach, describe, expect, it, vi } from "vitest";
import { emailSiteUrl } from "./site";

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
});
