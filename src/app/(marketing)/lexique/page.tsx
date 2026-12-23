import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Disclaimer } from "@/components/common/disclaimer";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Lexique de la bourse BRVM — définitions simples",
  description:
    "Action, dividende, PER, rendement, SGI… Les mots de la Bourse régionale des valeurs mobilières (BRVM) expliqués simplement, avec un exemple et leur application à la BRVM.",
  alternates: { canonical: "/lexique" },
};

/** Première lettre sans accent, pour regrouper les termes (É avec E…). */
function initial(term: string) {
  const letter = term.normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(letter) ? letter : "#";
}

export default async function LexiquePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("glossary_terms").select("slug, term, simple_definition").eq("is_published", true).order("term").limit(1000);
  const terms = (data ?? []).filter((t) => /^[a-z0-9-]{2,80}$/.test(t.slug));
  const groups = new Map<string, typeof terms>();
  for (const t of terms) groups.set(initial(t.term), [...(groups.get(initial(t.term)) ?? []), t]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Lexique</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Les mots de la bourse, expliqués simplement</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Chaque définition tient en une phrase, avec un exemple et son application à la BRVM. Pour aller plus loin, l&apos;Académie BRVM PILOT propose des
        parcours gratuits pour débuter.
      </p>

      {terms.length === 0 ? (
        <p className="mt-10 rounded-xl border bg-card p-6 text-muted-foreground">Le lexique est en cours de rédaction. Revenez bientôt.</p>
      ) : (
        <div className="mt-10 space-y-10">
          {[...groups.entries()].map(([letter, items]) => (
            <section key={letter} aria-labelledby={`lettre-${letter}`}>
              <h2 id={`lettre-${letter}`} className="border-b pb-2 text-xl font-semibold text-gold-text">
                {letter}
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {items.map((t) => (
                  <li key={t.slug}>
                    <Link href={`/lexique/${t.slug}`} className="block h-full rounded-xl border bg-card p-4 transition-colors hover:border-gold/50">
                      <span className="font-medium">{t.term}</span>
                      <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{t.simple_definition}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <div className="mt-14 rounded-2xl border bg-card p-6 text-center sm:p-8">
        <p className="text-lg font-semibold">Apprenez la BRVM pas à pas</p>
        <p className="mt-2 text-sm text-muted-foreground">Lexique complet, Académie, suivi de portefeuille et bilan quotidien de la séance : gratuit pour commencer.</p>
        <Link href="/inscription" className={buttonVariants({ size: "lg", className: "mt-5" })}>
          Créer mon compte gratuit
        </Link>
      </div>
      <Disclaimer className="mt-8" />
    </div>
  );
}
