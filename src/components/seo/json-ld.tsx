import { headers } from "next/headers";

/**
 * Données structurées (schema.org) pour les moteurs de recherche.
 * Le contenu est sérialisé sans HTML possible (« < » échappé) et porte le nonce CSP.
 */
export async function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: json }} />;
}
