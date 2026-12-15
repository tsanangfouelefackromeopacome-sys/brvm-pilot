import type { Metadata } from "next";
import Link from "next/link";
import { GlossaryQuiz } from "@/components/inspiration/glossary-quiz";
import { getGlossary } from "@/server/queries/content";

export const metadata: Metadata = { title: "Quiz du lexique" };

export default async function QuizPage() {
  const terms = await getGlossary();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <GlossaryQuiz terms={terms.map((t) => ({ term: t.term, slug: t.slug, definition: t.simple_definition }))} />
      <p className="text-center text-xs text-muted-foreground">
        Envie d'aller plus loin ? Les cours de l'
        <Link href="/academie" className="text-gold-text underline underline-offset-2 hover:decoration-2">
          Académie
        </Link>{" "}
        proposent des quiz notés et suivis dans votre progression.
      </p>
    </div>
  );
}
