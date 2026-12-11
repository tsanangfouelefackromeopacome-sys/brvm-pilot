import { describe, expect, it } from "vitest";
import { videoSchema } from "@/lib/validation/cms";
import { detectVideoPlatform } from "./videos";

describe("detectVideoPlatform", () => {
  it("reconnaît les plateformes acceptées en https", () => {
    expect(detectVideoPlatform("https://www.tiktok.com/@podcastopulence/video/7412345678901234567")).toBe("tiktok");
    expect(detectVideoPlatform("https://vm.tiktok.com/ZMabc123/")).toBe("tiktok");
    expect(detectVideoPlatform("https://www.youtube.com/watch?v=abc123")).toBe("youtube");
    expect(detectVideoPlatform("https://youtu.be/abc123")).toBe("youtube");
    expect(detectVideoPlatform("https://web.facebook.com/reel/123")).toBe("facebook");
    expect(detectVideoPlatform("https://fb.watch/abc/")).toBe("facebook");
    expect(detectVideoPlatform("https://www.instagram.com/reel/abc/")).toBe("instagram");
  });

  it("refuse tout autre lien", () => {
    expect(detectVideoPlatform("http://www.tiktok.com/@a/video/1")).toBeNull();
    expect(detectVideoPlatform("https://tiktok.com.exemple.com/video")).toBeNull();
    expect(detectVideoPlatform("https://exemple.com/?u=https://www.tiktok.com/")).toBeNull();
    expect(detectVideoPlatform("https://user:pass@www.tiktok.com/")).toBeNull();
    expect(detectVideoPlatform("https://www.tiktok.com:8443/")).toBeNull();
    expect(detectVideoPlatform("javascript:alert(1)")).toBeNull();
    expect(detectVideoPlatform("pas un lien")).toBeNull();
  });
});

describe("videoSchema", () => {
  const base = { title: "Comprendre le dividende", publishedOn: "2026-12-11", isActive: true };

  it("ajoute la plateforme détectée", () => {
    const parsed = videoSchema.safeParse({ ...base, url: " https://www.tiktok.com/@podcastopulence/video/1 " });
    expect(parsed.success && parsed.data).toMatchObject({ platform: "tiktok", url: "https://www.tiktok.com/@podcastopulence/video/1" });
  });

  it("signale un lien non pris en charge sur le champ url", () => {
    const parsed = videoSchema.safeParse({ ...base, url: "https://exemple.com/video" });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(["url"]);
  });
});
