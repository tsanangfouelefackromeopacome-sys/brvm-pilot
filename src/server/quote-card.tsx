import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { displayAuthor } from "@/lib/content/constants";
import { isFounderQuote } from "@/lib/content/founder";
import { CARD_SIZE, cardFontSize } from "@/lib/content/quote-card-layout";

/**
 * Image d'une citation sur le modèle visuel du fondateur : fond noir, en-tête
 * (photo, nom, badge, pseudonyme) repris de son modèle, citation en dessous.
 * Les fichiers (en-tête, police IBM Plex Sans sous licence OFL) sont lus une seule fois.
 */
const ASSETS = join(process.cwd(), "src/assets/citation");

type Font = { name: string; data: Buffer; weight: 400 | 500 | 600; style: "normal" | "italic" };
type CardAssets = { header: string; fonts: Font[] };

let assets: Promise<CardAssets> | null = null;

function loadAssets(): Promise<CardAssets> {
  assets ??= (async (): Promise<CardAssets> => {
    const [header, regular, semibold, italic] = await Promise.all([
      readFile(join(ASSETS, "entete.png"), "base64"),
      readFile(join(ASSETS, "ibm-plex-sans-latin-400-normal.woff")),
      readFile(join(ASSETS, "ibm-plex-sans-latin-600-normal.woff")),
      readFile(join(ASSETS, "ibm-plex-sans-latin-500-italic.woff")),
    ]);
    return {
      header: `data:image/png;base64,${header}`,
      fonts: [
        { name: "Plex", data: regular, weight: 400, style: "normal" },
        { name: "Plex", data: semibold, weight: 600, style: "normal" },
        { name: "Plex", data: italic, weight: 500, style: "italic" },
      ],
    };
  })().catch((error: unknown) => {
    assets = null;
    throw error;
  });
  return assets;
}

export interface CardQuote {
  text: string;
  author_name: string | null;
  author_verified: boolean;
}

const ORANGE = "#E98B2B";
const BLUE = "#2F86FF";

export async function renderQuoteCard(quote: CardQuote, options: { host: string; headers?: Record<string, string> }) {
  const { header, fonts } = await loadAssets();
  // Le nom du fondateur figure déjà dans l'en-tête : la ligne d'auteur ne sert qu'aux autres auteurs vérifiés
  const author = isFounderQuote(quote) ? null : displayAuthor(quote);
  const text = quote.text.trim().replace(/'/g, "’");
  const fontSize = cardFontSize(text);

  return new ImageResponse(
    (
      <div style={{ width: CARD_SIZE, height: CARD_SIZE, display: "flex", flexDirection: "column", backgroundColor: "#000", fontFamily: "Plex" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendu d'image côté serveur */}
        <img src={header} width={CARD_SIZE} height={344} alt="" style={{ width: CARD_SIZE, height: 344 }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 88px" }}>
          <div style={{ display: "flex", height: 84, fontSize: 150, lineHeight: 1, fontWeight: 600, color: ORANGE }}>“</div>
          <div style={{ display: "flex", color: "#FFFFFF", fontSize, fontWeight: 600, lineHeight: 1.28, letterSpacing: -0.5 }}>{text}</div>
          {author && <div style={{ display: "flex", marginTop: 30, color: BLUE, fontSize: 34, fontStyle: "italic", fontWeight: 500 }}>— {author}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 88px 52px", fontSize: 24, color: "#8B919C" }}>
          <div style={{ display: "flex", fontWeight: 600, letterSpacing: 5, color: "#D9B25F" }}>BRVM PILOT</div>
          <div style={{ display: "flex" }}>{options.host}</div>
        </div>
      </div>
    ),
    { width: CARD_SIZE, height: CARD_SIZE, fonts, headers: options.headers },
  );
}
