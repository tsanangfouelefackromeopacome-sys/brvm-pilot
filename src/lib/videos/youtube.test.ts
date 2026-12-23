import { describe, expect, it } from "vitest";
import {
  channelUploadsPlaylist,
  classifyVideo,
  formatDuration,
  isBrvmVideo,
  isHashtagOnlyTitle,
  parseFeedInfo,
  parsePlaylistInput,
  playlistFeedUrl,
  isoDurationSeconds,
  parseChannel,
  parseChannelInput,
  parsePlaylistInfo,
  parsePlaylistPage,
  parseSearchIds,
  parseVideoDetails,
  parseVideoInput,
  parseYoutubeFeed,
} from "./youtube";

const CHANNEL = "UC0000000000000000000001";

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>Chaîne de test</title>
 <author><name>Chaîne de test</name></author>
 <entry>
  <id>yt:video:AAAAAAAAAA1</id>
  <yt:videoId>AAAAAAAAAA1</yt:videoId>
  <yt:channelId>${CHANNEL}</yt:channelId>
  <title>BRVM : comprendre le PER &amp; choisir ses actions</title>
  <author><name>Chaîne de test</name></author>
  <published>2026-12-10T08:00:00+00:00</published>
  <media:group><media:description>Une méthode simple.&#10;Abonnez-vous !</media:description></media:group>
 </entry>
 <entry>
  <yt:videoId>trop-court</yt:videoId>
  <title>Entrée invalide</title>
  <published>2026-12-10T08:00:00+00:00</published>
 </entry>
 <entry>
  <yt:videoId>AAAAAAAAAA2</yt:videoId>
  <yt:channelId>${CHANNEL}</yt:channelId>
  <title>Ma recette de cuisine</title>
  <published>2026-12-09T08:00:00+00:00</published>
  <media:group><media:description></media:description></media:group>
 </entry>
</feed>`;

describe("flux RSS d'une chaîne", () => {
  it("lit les vidéos et ignore les entrées invalides", () => {
    const videos = parseYoutubeFeed(FEED);
    expect(videos).toHaveLength(2);
    expect(videos[0]).toEqual({
      youtubeId: "AAAAAAAAAA1",
      title: "BRVM : comprendre le PER & choisir ses actions",
      description: "Une méthode simple.\nAbonnez-vous !",
      channelId: CHANNEL,
      channelTitle: "Chaîne de test",
      publishedAt: "2026-12-10T08:00:00.000Z",
    });
  });

  it("renvoie une liste vide pour un contenu illisible", () => {
    expect(parseYoutubeFeed("pas du xml")).toEqual([]);
    expect(parseYoutubeFeed("<html><body>Erreur</body></html>")).toEqual([]);
  });
});

describe("filtre BRVM", () => {
  it("exige le mot BRVM pour les autres chaînes", () => {
    expect(isBrvmVideo("Investir à la BRVM en 2026", "")).toBe(true);
    expect(isBrvmVideo("Les actions qui paient", "Cotées à la Bourse Régionale des Valeurs Mobilières")).toBe(true);
    expect(isBrvmVideo("Investir en bourse à Paris", "CAC 40 et Euronext")).toBe(false);
    expect(isBrvmVideo("Ma recette de cuisine", "")).toBe(false);
  });

  it("accepte les vidéos d'investissement de la chaîne du fondateur", () => {
    expect(isBrvmVideo("1 million + 100 000 F par mois pendant 25 ans : la puissance de la bourse", "", { founder: true })).toBe(true);
    expect(isBrvmVideo("Apprends à investir pour faire fructifier ton argent.", "", { founder: true })).toBe(true);
    expect(isBrvmVideo("Joyeux anniversaire maman", "", { founder: true })).toBe(false);
  });

  it("écarte les titres faits uniquement de hashtags (sauf sur la chaîne du fondateur)", () => {
    expect(isHashtagOnlyTitle("#bourseafricaine #brvm #trading")).toBe(true);
    expect(isHashtagOnlyTitle("  #BRVM #Investissement 🔥📈 #shorts")).toBe(true);
    expect(isHashtagOnlyTitle("Shorts #brvm #bourse")).toBe(true);
    expect(isHashtagOnlyTitle("Technique pour allouer capital Brvm #investissement")).toBe(false);
    expect(isHashtagOnlyTitle("brvm")).toBe(false);
    expect(isHashtagOnlyTitle("Analyse de la BRVM du 7 au 11 décembre")).toBe(false);
    expect(isBrvmVideo("#bourseafricaine #brvm #investissement", "Investir à la BRVM")).toBe(false);
    expect(isBrvmVideo("#Investissement #BRVM #NGX", "", { founder: true })).toBe(true);
  });
});

describe("classement par thème", () => {
  it.each([
    ["Investir à la BRVM sans effort ? Découvre les SGO", "fonds"],
    ["BRVM : la méthode complète pour choisir tes actions (cas réel Sonatel)", "analyse"],
    ["Le PER, c'est l'outil pour savoir si une action de la BRVM est chère ou pas", "analyse"],
    ["Comment investir à la BRVM ? Le schéma complet", "debuter"],
    ["Ta première action à la BRVM : ce qui se passe vraiment sur ton compte", "debuter"],
    ["La BRVM a battu le CAC 40, le DAX et Wall Street en 2025", "marche"],
    ["Combien de dividendes pour vivre de la BRVM ?", "dividendes"],
    ["Emprunt obligataire : comment souscrire à un APE", "obligations"],
    ["Introduction en bourse à la BRVM : comment participer", "operations"],
    ["100 millions pour son fils : immobilier ou BRVM ?", "strategie"],
    ["BRVM", "autres"],
  ] as const)("« %s » → %s", (title, theme) => {
    expect(classifyVideo(title)).toBe(theme);
  });
});

describe("saisie de l'administrateur", () => {
  it("reconnaît les liens de vidéo", () => {
    expect(parseVideoInput("https://www.youtube.com/watch?v=hYcWMgRiu4k&t=10")).toBe("hYcWMgRiu4k");
    expect(parseVideoInput("https://youtu.be/hYcWMgRiu4k")).toBe("hYcWMgRiu4k");
    expect(parseVideoInput("https://youtube.com/shorts/JLqYOVyr9PU?feature=share")).toBe("JLqYOVyr9PU");
    expect(parseVideoInput("https://www.youtube.com/live/JLqYOVyr9PU")).toBe("JLqYOVyr9PU");
    expect(parseVideoInput("hYcWMgRiu4k")).toBe("hYcWMgRiu4k");
    expect(parseVideoInput("https://vimeo.com/123456")).toBeNull();
    expect(parseVideoInput("https://evil.example/watch?v=hYcWMgRiu4k")).toBeNull();
    expect(parseVideoInput("javascript:alert(1)")).toBeNull();
  });

  it("reconnaît les chaînes par identifiant, lien ou nom", () => {
    expect(parseChannelInput(CHANNEL)).toEqual({ channelId: CHANNEL });
    expect(parseChannelInput(`https://www.youtube.com/channel/${CHANNEL}`)).toEqual({ channelId: CHANNEL });
    expect(parseChannelInput("https://www.youtube.com/@MrLopulence/videos")).toEqual({ handle: "MrLopulence" });
    expect(parseChannelInput("@MrLopulence")).toEqual({ handle: "MrLopulence" });
    expect(parseChannelInput("https://example.com/channel/" + CHANNEL)).toBeNull();
    expect(parseChannelInput("bonjour")).toBeNull();
  });
});

describe("réponses de l'API YouTube", () => {
  it("lit les identifiants des recherches et des listes de vidéos", () => {
    expect(parseSearchIds({ items: [{ id: { videoId: "AAAAAAAAAA1" } }, { id: { channelId: "x" } }, { id: { videoId: "AAAAAAAAAA1" } }] })).toEqual(["AAAAAAAAAA1"]);
    expect(parseSearchIds({ error: { code: 403 } })).toEqual([]);
    expect(parsePlaylistPage({ nextPageToken: "P2", items: [{ contentDetails: { videoId: "AAAAAAAAAA2" } }] })).toEqual({ ids: ["AAAAAAAAAA2"], next: "P2" });
  });

  it("lit les détails d'une vidéo", () => {
    const [v] = parseVideoDetails({
      items: [
        {
          id: "AAAAAAAAAA1",
          snippet: { title: "BRVM : le point", description: "Texte", channelId: CHANNEL, channelTitle: "Test", publishedAt: "2026-12-01T10:00:00Z", liveBroadcastContent: "none" },
          status: { embeddable: false, privacyStatus: "public" },
          contentDetails: { duration: "PT12M5S" },
        },
        { id: "AAAAAAAAAA2" },
      ],
    });
    expect(v).toMatchObject({ youtubeId: "AAAAAAAAAA1", embeddable: false, privacy: "public", durationSeconds: 725, live: "none" });
    expect(parseChannel({ items: [{ id: CHANNEL, snippet: { title: "Test" } }] })).toEqual({ channelId: CHANNEL, title: "Test" });
    expect(parseChannel({ items: [] })).toBeNull();
  });

  it("convertit les durées", () => {
    expect(isoDurationSeconds("PT1H2M3S")).toBe(3723);
    expect(isoDurationSeconds("PT45S")).toBe(45);
    expect(isoDurationSeconds("P0D")).toBe(0);
    expect(isoDurationSeconds(undefined)).toBeNull();
    expect(formatDuration(3723)).toBe("1:02:03");
    expect(formatDuration(725)).toBe("12:05");
    expect(formatDuration(0)).toBeNull();
  });
});

describe("parcours (playlists)", () => {
  const ID = "PLlNmxX71FV-hQAgfrPHmAA7ucrqta0oxn";
  it("reconnaît une playlist par son lien ou son identifiant", () => {
    expect(parsePlaylistInput(ID)).toBe(ID);
    expect(parsePlaylistInput(`https://www.youtube.com/playlist?list=${ID}`)).toBe(ID);
    expect(parsePlaylistInput(`https://youtube.com/watch?v=abcdefghijk&list=${ID}&index=3`)).toBe(ID);
    expect(parsePlaylistInput(`https://m.youtube.com/playlist?list=${ID}`)).toBe(ID);
  });

  it("refuse les listes automatiques et les autres sites", () => {
    expect(parsePlaylistInput("https://www.youtube.com/playlist?list=UU0e442RfqOmEntsPWsASx6A")).toBeNull();
    expect(parsePlaylistInput("https://www.youtube.com/watch?v=abcdefghijk&list=RDabcdefghijk")).toBeNull();
    expect(parsePlaylistInput(`https://example.com/playlist?list=${ID}`)).toBeNull();
    expect(parsePlaylistInput(`javascript:alert(1)//list=${ID}`)).toBeNull();
    expect(parsePlaylistInput("https://www.youtube.com/@RichbourseBRVM")).toBeNull();
  });

  it("lit le titre et la chaîne d'une playlist dans son flux", () => {
    expect(playlistFeedUrl(ID)).toBe(`https://www.youtube.com/feeds/videos.xml?playlist_id=${ID}`);
    const feed = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>INITIATION BRVM</title><author><name>L'ECOLE DE LA BOURSE</name></author></feed>`;
    expect(parseFeedInfo(feed)).toEqual({ title: "INITIATION BRVM", author: "L'ECOLE DE LA BOURSE" });
    expect(parseFeedInfo("<html>erreur</html>")).toBeNull();
    expect(parseFeedInfo("pas du xml <<<")).toBeNull();
  });
});

describe("secours par l'API YouTube", () => {
  it("donne la playlist des vidéos mises en ligne d'une chaîne", () => {
    expect(channelUploadsPlaylist("UC0e442RfqOmEntsPWsASx6A")).toBe("UU0e442RfqOmEntsPWsASx6A");
  });

  it("lit le titre et la chaîne d'une playlist (playlists.list)", () => {
    expect(parsePlaylistInfo({ items: [{ snippet: { title: "Initiation BRVM", channelTitle: "Chaîne test" } }] })).toEqual({ title: "Initiation BRVM", author: "Chaîne test" });
    expect(parsePlaylistInfo({ items: [] })).toBeNull();
    expect(parsePlaylistInfo({ items: [{ snippet: { title: "" } }] })).toBeNull();
    expect(parsePlaylistInfo("pas du json")).toBeNull();
  });
});

describe("lettres stylisées et émojis (chaîne du fondateur)", () => {
  it("raccourcit titre et description sans laisser de demi-caractère, refusé par la base", () => {
    const bold = "𝐋𝐚 𝐁𝐑𝐕𝐌 𝐩𝐨𝐮𝐫 𝐥𝐞𝐬 𝐍𝐔𝐋𝐒 📘 ";
    for (let pad = 0; pad < 4; pad++) {
      const [v] = parseVideoDetails({
        items: [
          {
            id: "CCCCCCCCCC1",
            snippet: {
              title: "x".repeat(pad) + bold.repeat(20),
              description: "y".repeat(pad) + bold.repeat(60),
              channelId: CHANNEL,
              channelTitle: "Chaîne",
              publishedAt: "2026-12-22T08:00:00Z",
            },
          },
        ],
      });
      expect(v.title.length).toBeLessThanOrEqual(200);
      expect(v.description.length).toBeLessThanOrEqual(600);
      expect(/\p{Surrogate}/u.test(v.title + v.description)).toBe(false);
      expect(() => JSON.parse(JSON.stringify(v))).not.toThrow();
    }
  });
});
