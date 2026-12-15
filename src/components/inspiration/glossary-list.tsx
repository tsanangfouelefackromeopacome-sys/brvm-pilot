"use client";

import { ChevronDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { ContentActions } from "./content-actions";
import { GlossaryTermBody, type GlossaryTermData } from "./glossary-term";

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function GlossaryList({ terms, favoriteIds, siteUrl, ebookPromo }: { terms: GlossaryTermData[]; favoriteIds: string[]; siteUrl: string; ebookPromo: React.ReactNode }) {
  const [q, setQ] = useState("");
  const favs = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const filtered = useMemo(() => {
    const s = normalize(q.trim());
    return s ? terms.filter((t) => normalize(`${t.term} ${t.simple_definition}`).includes(s)) : terms;
  }, [q, terms]);
  // Index alphabétique : chaque lettre renvoie au premier terme correspondant
  const letters = [...new Set(terms.map((t) => normalize(t.term)[0].toUpperCase()))];

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un terme (ex. dividende, SGI, PER…)" aria-label="Rechercher dans le lexique" className="h-10 pl-9" />
      </div>
      {!q && (
        <nav aria-label="Index alphabétique" className="flex flex-wrap gap-1.5 text-xs">
          {letters.map((letter) => (
            <a
              key={letter}
              href={`#${terms.find((t) => normalize(t.term)[0].toUpperCase() === letter)?.slug}`}
              className="rounded border px-2 py-1 text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground"
            >
              {letter}
            </a>
          ))}
        </nav>
      )}
      {filtered.length === 0 ? (
        <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Aucun terme ne correspond à « {q} ». Posez la question à l'assistant PILOT IA.</p>
      ) : (
        <ul className="space-y-2">
          {filtered.map((t) => (
            <li key={t.id} id={t.slug} className="scroll-mt-24">
              <details className="group rounded-xl border bg-card open:border-gold/40">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block font-semibold">{t.term}</span>
                    <span className="block truncate text-xs text-muted-foreground group-open:hidden">{t.simple_definition}</span>
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="space-y-4 border-t px-4 pt-4 pb-5">
                  <GlossaryTermBody term={t} />
                  {t.related_terms.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Voir aussi :{" "}
                      {t.related_terms.map((r, i) => {
                        const target = terms.find((x) => normalize(x.term) === normalize(r));
                        return (
                          <span key={r}>
                            {i > 0 && ", "}
                            {target ? (
                              <a href={`#${target.slug}`} className="text-gold-text underline underline-offset-2 hover:decoration-2">
                                {r}
                              </a>
                            ) : (
                              r
                            )}
                          </span>
                        );
                      })}
                    </p>
                  )}
                  <ContentActions
                    entityType="glossary_term"
                    entityId={t.id}
                    text={`${t.term} : ${t.simple_definition}`}
                    shareUrl={`${siteUrl}/lexique/${t.slug}`}
                    isFavorite={favs.has(t.id)}
                  />
                  {t.show_ebook_promo && ebookPromo}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
