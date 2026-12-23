import { afterEach, describe, expect, it, vi } from "vitest";
import { ChannelReadError, readChannelVideos } from "./videos";

/**
 * Lecture d'une chaîne suivie : flux RSS d'abord, API YouTube en secours quand YouTube ne sert
 * pas le flux. Aucun appel réseau : YouTube et son API sont simulés.
 */

const CHANNEL = "UC0e442RfqOmEntsPWsASx6A";
const KEY = "cle_youtube_factice_pour_les_tests_0001";

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <title>Chaîne test</title><author><name>Chaîne test</name></author>
  <entry>
    <yt:videoId>AAAAAAAAAA1</yt:videoId><yt:channelId>${CHANNEL}</yt:channelId>
    <title>Investir à la BRVM : les bases</title><published>2026-12-20T10:00:00+00:00</published>
    <media:group><media:description>Première vidéo</media:description></media:group>
  </entry>
</feed>`;

const details = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  snippet: { title: `Vidéo BRVM ${id}`, description: "Bourse", channelId: CHANNEL, channelTitle: "Chaîne test", publishedAt: "2026-12-22T08:00:00Z", liveBroadcastContent: "none" },
  status: { embeddable: true, privacyStatus: "public" },
  contentDetails: { duration: "PT10M" },
  ...over,
});

function mockYoutube({ feedStatus, api }: { feedStatus: number; api?: (url: URL) => Response }) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    calls.push(`${url.hostname}${url.pathname}`);
    if (url.hostname === "www.youtube.com" && url.pathname === "/feeds/videos.xml") {
      return feedStatus === 200 ? new Response(FEED, { status: 200 }) : new Response("<html>Error</html>", { status: feedStatus });
    }
    if (url.hostname === "www.googleapis.com" && api) return api(url);
    throw new Error(`appel inattendu : ${url}`);
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("readChannelVideos", () => {
  it("lit le flux RSS quand YouTube le sert, sans toucher à l'API", async () => {
    const calls = mockYoutube({ feedStatus: 200 });
    const r = await readChannelVideos(CHANNEL, KEY);
    expect(r.viaApi).toBe(false);
    expect(r.videos.map((v) => v.youtubeId)).toEqual(["AAAAAAAAAA1"]);
    expect(calls).toEqual(["www.youtube.com/feeds/videos.xml"]);
  });

  it("passe par l'API quand le flux répond 503 : 15 dernières vidéos publiques, sans les directs ni les privées", async () => {
    const seen: URL[] = [];
    mockYoutube({
      feedStatus: 503,
      api: (url) => {
        seen.push(url);
        if (url.pathname.endsWith("/playlistItems")) {
          return Response.json({ items: ["BBBBBBBBBB1", "BBBBBBBBBB2", "BBBBBBBBBB3"].map((videoId) => ({ contentDetails: { videoId } })) });
        }
        return Response.json({
          items: [
            details("BBBBBBBBBB1"),
            details("BBBBBBBBBB2", { status: { embeddable: true, privacyStatus: "private" } }),
            details("BBBBBBBBBB3", { snippet: { ...details("x").snippet, liveBroadcastContent: "upcoming" } }),
          ],
        });
      },
    });
    const r = await readChannelVideos(CHANNEL, KEY);
    expect(r.viaApi).toBe(true);
    expect(r.videos.map((v) => v.youtubeId)).toEqual(["BBBBBBBBBB1"]);
    const playlist = seen.find((u) => u.pathname.endsWith("/playlistItems"))!;
    expect(playlist.searchParams.get("playlistId")).toBe(`UU${CHANNEL.slice(2)}`);
    expect(playlist.searchParams.get("maxResults")).toBe("15");
  });

  it("sans clé YouTube : message clair qui désigne la panne de YouTube", async () => {
    mockYoutube({ feedStatus: 503 });
    const err = await readChannelVideos(CHANNEL, null).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ChannelReadError);
    expect((err as Error).message).toBe("YouTube ne sert pas le flux RSS de la chaîne pour le moment (erreur 503 de son côté).");
  });

  it("si l'API échoue aussi, les deux causes sont données, jamais la clé", async () => {
    mockYoutube({ feedStatus: 503, api: () => Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 }) });
    const err = await readChannelVideos(CHANNEL, KEY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ChannelReadError);
    const msg = (err as Error).message;
    expect(msg).toContain("erreur 503 de son côté");
    expect(msg).toContain("Quota quotidien de l'API YouTube atteint");
    expect(msg).not.toContain(KEY);
  });

  it("flux introuvable (404) : chaîne supprimée ou identifiant erroné", async () => {
    mockYoutube({ feedStatus: 404 });
    await expect(readChannelVideos(CHANNEL, null)).rejects.toThrow("Flux RSS introuvable : chaîne supprimée ou identifiant erroné.");
  });
});
