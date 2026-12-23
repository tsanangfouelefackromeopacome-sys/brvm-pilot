import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// Police à chasse fixe : seulement dans quelques écrans d'administration. Pas de
// préchargement, pour ne pas ralentir chaque page sur un téléphone à connexion lente.
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "BRVM PILOT — Comprendre les marchés. Maîtriser ses investissements.",
    template: "%s · BRVM PILOT",
  },
  description:
    "Votre compagnon intelligent pour comprendre la BRVM, suivre vos investissements et développer votre culture financière. Plateforme éducative.",
  applicationName: "BRVM PILOT",
  keywords: [
    "BRVM",
    "Bourse régionale des valeurs mobilières",
    "investir à la BRVM",
    "bourse Afrique de l'Ouest",
    "UEMOA",
    "actions BRVM",
    "dividendes BRVM",
    "SGI",
    "apprendre la bourse",
    "BRVM Composite",
  ],
  authors: [{ name: "BRVM PILOT" }],
  creator: "BRVM PILOT",
  openGraph: {
    title: "BRVM PILOT",
    description: "Comprendre les marchés. Maîtriser ses investissements. Construire son patrimoine.",
    siteName: "BRVM PILOT",
    locale: "fr_FR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BRVM PILOT",
    description: "Comprendre la BRVM, suivre ses investissements et développer sa culture financière.",
  },
  // Codes de validation Google Search Console et Bing Webmaster Tools (publics par nature),
  // renseignés dans Vercel : GOOGLE_SITE_VERIFICATION, BING_SITE_VERIFICATION.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#101114" },
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce CSP généré par le proxy (src/proxy.ts) pour le script anti-flash du thème.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="fr" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  );
}
