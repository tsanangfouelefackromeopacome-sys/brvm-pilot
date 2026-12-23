import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { GlossaryTermBody } from "@/components/inspiration/glossary-term";
import { SharePage } from "@/components/inspiration/share-page";
import { createClient } from "@/lib/supabase/server";

type Params = Promise<{ slug: string }>;

const getTerm = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("glossary_terms").select("*").eq("slug", slug).eq("is_published", true).maybeSingle();
  return data;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const term = await getTerm((await params).slug);
  if (!term) return { title: "Terme introuvable" };
  return {
    title: `${term.term} — définition simple`,
    description: term.simple_definition,
    alternates: { canonical: `/lexique/${term.slug}` },
    openGraph: { title: `${term.term} — définition simple · BRVM PILOT`, description: term.simple_definition, type: "article" },
  };
}

export default async function PublicTermPage({ params }: { params: Params }) {
  const term = await getTerm((await params).slug);
  if (!term) notFound();
  return (
    <SharePage eyebrow="Lexique de la bourse">
      <h1 className="mb-4 text-2xl font-semibold tracking-tight sm:text-3xl">{term.term}</h1>
      <GlossaryTermBody term={term} />
    </SharePage>
  );
}
