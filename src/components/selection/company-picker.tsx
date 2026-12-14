"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { WatchButton } from "@/components/market/watch-button";
import { Input } from "@/components/ui/input";

export interface PickerCompany {
  securityId: string;
  symbol: string;
  name: string;
  sector: string;
}

const norm = (s: string) => s.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Recherche d'une société cotée par nom ou symbole, avec le bouton « Suivre ». */
export function CompanyPicker({ companies, followedIds }: { companies: PickerCompany[]; followedIds: string[] }) {
  const [query, setQuery] = useState("");
  const followed = new Set(followedIds);
  const results = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return [];
    return companies.filter((c) => norm(c.symbol).includes(q) || norm(c.name).includes(q)).slice(0, 8);
  }, [companies, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nom ou symbole (ex. SNTS)"
          aria-label="Rechercher une société cotée"
          className="pl-9"
        />
      </div>
      {query.trim() !== "" && (
        <ul className="divide-y rounded-xl border" aria-live="polite">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">Aucune société ne correspond à « {query.trim()} ».</li>
          ) : (
            results.map((c) => (
              <li key={c.securityId} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {c.symbol} <span className="font-normal text-muted-foreground">· {c.name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{c.sector}</p>
                </div>
                <WatchButton securityId={c.securityId} symbol={c.symbol} followed={followed.has(c.securityId)} withLabel />
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
