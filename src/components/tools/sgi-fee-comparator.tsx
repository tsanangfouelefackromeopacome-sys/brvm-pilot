"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { normalizeBroker } from "@/lib/brokers/match";
import type { GridHighlights } from "@/lib/finance/sgi-grid";

export interface SgiFeeRow {
  id: string;
  name: string;
  country: string | null;
  accountMinimum: string | null;
  tariff: {
    highlights: GridHighlights;
    fallbackCourtage: string;
    isMax: boolean;
    exclTax: boolean;
    sourceShort: string;
  } | null;
}

/** Liste filtrable des SGI agréées avec les principaux frais de leur grille publiée. */
export function SgiFeeComparator({ rows }: { rows: SgiFeeRow[] }) {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const countries = useMemo(() => [...new Set(rows.map((r) => r.country).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "fr")), [rows]);
  const q = normalizeBroker(query);
  const shown = rows.filter((r) => (!country || r.country === country) && (!q || normalizeBroker(r.name).includes(q)));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher une SGI</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une SGI (nom ou sigle)" className="h-10 pl-9" type="search" />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">Pays</span>
          <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)} className="h-10">
            <option value="">Tous les pays</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {shown.length} SGI sur {rows.length}
      </p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {shown.map((r) => (
          <li key={r.id} className="flex flex-col rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/outils/frais-sgi/${r.id}`} className="font-medium text-balance hover:text-gold-text hover:underline">
                  {r.name}
                </Link>
                {r.country && <p className="text-xs text-muted-foreground">{r.country}</p>}
              </div>
              {r.tariff && (
                <span className="flex shrink-0 gap-1">
                  {r.tariff.isMax && <Badge variant="outline">Taux maximum</Badge>}
                  {r.tariff.exclTax && <Badge variant="outline">Hors taxes</Badge>}
                </span>
              )}
            </div>
            {r.tariff ? (
              <>
                <dl className="mt-3 grid gap-x-3 gap-y-1.5 text-xs sm:grid-cols-[9rem_1fr]">
                  <Item label="Achat ou vente en bourse" value={r.tariff.highlights.courtage ?? r.tariff.fallbackCourtage} />
                  <Item label="Cession sur dossier" value={r.tariff.highlights.dossier} />
                  <Item label="Garde des titres" value={r.tariff.highlights.conservation} />
                  <Item label="Tenue de compte" value={r.tariff.highlights.tenueCompte} />
                  <Item label="Dépôt pour ouvrir un compte" value={r.accountMinimum} />
                </dl>
                <p className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-muted-foreground">
                  <span>Source : {r.tariff.sourceShort}</span>
                  <Link href={`/outils/frais-sgi/${r.id}`} className="font-medium text-gold-text underline underline-offset-2">
                    Grille complète
                  </Link>
                </p>
              </>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                Grille tarifaire pas encore disponible dans BRVM PILOT. Elle sera ajoutée dès sa publication par l&apos;AMF-UMOA.
              </p>
            )}
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="text-sm text-muted-foreground">Aucune SGI ne correspond à votre recherche.</p>}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
