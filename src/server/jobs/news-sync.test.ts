import { afterEach, describe, expect, it, vi } from "vitest";
import { syncNewsSource } from "./news-sync";

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel>
  <item><title>Premier article importé</title><link>https://exemple.org/a</link><pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate><description>Extrait du premier article.</description></item>
  <item><title>Article déjà connu</title><link>https://exemple.org/b</link><pubDate>Mon, 07 Dec 2026 09:00:00 GMT</pubDate></item>
</channel></rss>`;

/** Client Supabase minimal : enregistre les insertions et mises à jour. */
function fakeDb(existingUrls: string[]) {
  const inserted: Record<string, unknown>[] = [];
  const updates: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      let op = "select";
      const builder = {
        select: () => builder,
        in: () => builder,
        eq: () => builder,
        insert: (row: Record<string, unknown>) => ((op = "insert"), inserted.push(row), builder),
        update: (patch: Record<string, unknown>) => ((op = "update"), updates.push(patch), builder),
        then: (resolve: (v: unknown) => void) =>
          resolve(
            table === "news_articles" && op === "select"
              ? { data: existingUrls.map((original_url) => ({ original_url })), error: null }
              : { data: null, error: null },
          ),
      };
      return builder;
    },
  };
  return { db: db as never, inserted, updates };
}

const source = { id: "src-1", name: "Source autorisée", url: "https://exemple.org/flux.xml", news_category: "dividendes" };

afterEach(() => vi.unstubAllGlobals());

describe("syncNewsSource", () => {
  it("importe les nouveaux articles en brouillon et ignore ceux déjà connus", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(RSS, { status: 200 })));
    const { db, inserted, updates } = fakeDb(["https://exemple.org/b"]);
    const result = await syncNewsSource(db, source);
    expect(result).toMatchObject({ status: "ok", imported: 1 });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      title: "Premier article importé",
      original_url: "https://exemple.org/a",
      status: "brouillon",
      category: "dividendes",
      source_name: "Source autorisée",
      is_demo: false,
    });
    expect(updates.at(-1)).toMatchObject({ status: "ok", last_error: null });
  });

  it("enregistre l'erreur quand le flux répond en erreur", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("indisponible", { status: 500 })));
    const { db, inserted, updates } = fakeDb([]);
    const result = await syncNewsSource(db, source);
    expect(result).toMatchObject({ status: "erreur", imported: 0, error: "Le flux a répondu avec le code 500." });
    expect(inserted).toHaveLength(0);
    expect(updates.at(-1)).toMatchObject({ status: "erreur" });
  });

  it("refuse une redirection vers un hôte interne", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest/meta-data" } })));
    const { db } = fakeDb([]);
    const result = await syncNewsSource(db, source);
    expect(result).toMatchObject({ status: "erreur", error: "Hôte non autorisé." });
  });
});
