import { describe, expect, it } from "vitest";
import { assertPublicHttpsUrl } from "./fetch-feed";
import { parseFeed, safeHttpUrl, toPlainText, truncate } from "./rss";

const NOW = new Date("2026-12-11T12:00:00Z");

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Source test</title>
  <item>
    <title><![CDATA[Résultats &amp; perspectives du secteur bancaire]]></title>
    <link>https://exemple.org/articles/1</link>
    <pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate>
    <description>&lt;p&gt;Un &lt;strong&gt;extrait&lt;/strong&gt; court.&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</description>
  </item>
  <item>
    <title>Lien dangereux</title>
    <link>javascript:alert(1)</link>
  </item>
  <item>
    <title>Doublon</title>
    <link>https://exemple.org/articles/1</link>
  </item>
  <item>
    <title>Date future corrigée</title>
    <link>https://exemple.org/articles/2</link>
    <pubDate>Fri, 01 Jan 2100 00:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom</title>
  <entry>
    <title type="html">Note sur l'économie de l'UEMOA</title>
    <link rel="self" href="https://exemple.org/self"/>
    <link rel="alternate" href="https://exemple.org/atom/1"/>
    <updated>2026-12-01T10:00:00Z</updated>
    <summary>Résumé Atom.</summary>
  </entry>
</feed>`;

describe("parseFeed", () => {
  it("lit un flux RSS, retire le HTML et ignore les liens non http(s) et les doublons", () => {
    const items = parseFeed(RSS, NOW);
    expect(items.map((i) => i.url)).toEqual(["https://exemple.org/articles/2", "https://exemple.org/articles/1"]);
    const first = items.find((i) => i.url.endsWith("/1"))!;
    expect(first.title).toBe("Résultats & perspectives du secteur bancaire");
    expect(first.excerpt).toBe("Un extrait court.");
    expect(first.publishedAt).toBe("2026-12-08T09:00:00.000Z");
  });

  it("ramène une date future à maintenant", () => {
    const item = parseFeed(RSS, NOW).find((i) => i.url.endsWith("/2"))!;
    expect(item.publishedAt).toBe(NOW.toISOString());
  });

  it("lit un flux Atom et choisit le lien « alternate »", () => {
    const [item] = parseFeed(ATOM, NOW);
    expect(item.url).toBe("https://exemple.org/atom/1");
    expect(item.excerpt).toBe("Résumé Atom.");
  });

  it("renvoie une liste vide pour un document invalide", () => {
    expect(parseFeed("<html><body>pas un flux</body></html>", NOW)).toEqual([]);
    expect(parseFeed("<<<", NOW)).toEqual([]);
  });
});

describe("utilitaires", () => {
  it("toPlainText décode les entités", () => {
    expect(toPlainText("L&#8217;action &laquo; SNTS &raquo;")).toBe("L’action « SNTS »");
  });
  it("truncate coupe proprement", () => {
    expect(truncate("investir avec méthode et patience", 20)).toBe("investir avec…");
    expect(truncate("court", 12)).toBe("court");
  });
  it("safeHttpUrl refuse les schémas et identifiants dangereux", () => {
    expect(safeHttpUrl("https://a.org/x")).toBe("https://a.org/x");
    expect(safeHttpUrl("data:text/html,x")).toBeNull();
    expect(safeHttpUrl("https://user:pw@a.org")).toBeNull();
  });
});

describe("assertPublicHttpsUrl", () => {
  it("accepte un flux https public", () => {
    expect(assertPublicHttpsUrl("https://exemple.org/flux.xml").hostname).toBe("exemple.org");
  });
  it.each(["http://exemple.org/flux", "https://localhost/flux", "https://127.0.0.1/flux", "https://10.0.0.5/f", "https://192.168.1.1/f", "https://169.254.169.254/latest", "https://[::1]/f", "https://intranet/f", "https://svc.internal/f"])(
    "refuse %s",
    (url) => {
      expect(() => assertPublicHttpsUrl(url)).toThrow();
    },
  );
});
