import { describe, expect, it } from "vitest";
import { canInstallAutomatically, detectInstallPlatform, installGuide, type InstallPlatform } from "./install";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1",
  iphoneWebView: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iphoneFacebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/520.0.0.38.101]",
  ipadDesktopMode:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 14; SM-A155F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36",
  androidTikTok:
    "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36 trill_380 BytedanceWebview/d8a21c6",
  windowsChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0",
  windowsFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:141.0) Gecko/20100101 Firefox/141.0",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
};

describe("installation de l'application", () => {
  it("reconnaît chaque appareil et navigateur", () => {
    const cases: [string, number, InstallPlatform][] = [
      [UA.iphoneSafari, 5, "ios-safari"],
      [UA.iphoneChrome, 5, "ios-other"],
      [UA.iphoneWebView, 5, "in-app"],
      [UA.iphoneFacebook, 5, "in-app"],
      [UA.ipadDesktopMode, 5, "ios-safari"],
      [UA.androidChrome, 5, "android"],
      [UA.androidWebView, 5, "in-app"],
      [UA.androidTikTok, 5, "in-app"],
      [UA.windowsChrome, 0, "desktop"],
      [UA.windowsEdge, 0, "desktop"],
      [UA.windowsFirefox, 0, "firefox"],
      [UA.macSafari, 0, "mac-safari"],
      [UA.macChrome, 0, "desktop"],
      ["", 0, "desktop"],
    ];
    for (const [ua, touch, expected] of cases) expect(detectInstallPlatform(ua, touch), ua).toBe(expected);
  });

  it("donne un guide concret pour chaque cas", () => {
    const platforms: InstallPlatform[] = ["in-app", "ios-safari", "ios-other", "android", "mac-safari", "firefox", "desktop"];
    for (const p of platforms) {
      const g = installGuide(p);
      expect(g.platform).toBe(p);
      expect(g.steps.length).toBeGreaterThanOrEqual(2);
      expect(g.title).toMatch(/Installer|Ouvrez/);
    }
    expect(installGuide("ios-safari").steps.map((s) => s.text).join(" ")).toMatch(/Partager.*Sur l'écran d'accueil.*Ajouter/);
    expect(installGuide("ios-safari").note).toMatch(/notifications du bilan du soir/);
    expect(installGuide("in-app").steps[1].text).toMatch(/Ouvrir dans le navigateur/);
    expect(installGuide("firefox").steps[0].text).toMatch(/Chrome ou Microsoft Edge/);
  });

  it("n'installe automatiquement que là où le navigateur le permet, et l'explique ailleurs", () => {
    expect(canInstallAutomatically("android")).toBe(true);
    expect(canInstallAutomatically("desktop")).toBe(true);
    for (const p of ["ios-safari", "ios-other", "in-app", "mac-safari", "firefox"] as InstallPlatform[]) {
      expect(canInstallAutomatically(p)).toBe(false);
      expect(installGuide(p).intro, p).toBeTruthy();
    }
    expect(installGuide("ios-safari").intro).toMatch(/Apple ne permet à aucun site de s'installer tout seul/);
  });
});
