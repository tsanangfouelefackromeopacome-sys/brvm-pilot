"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { Trend } from "@/components/common/trend";
import { NativeSelect } from "@/components/forms/native-select";
import { Input } from "@/components/ui/input";
import { formatCompactFCFA, formatFCFA, formatNumber } from "@/lib/format";
import type { Quote } from "@/lib/market/types";
import { cn } from "@/lib/utils";
import { WatchButton } from "./watch-button";

type SortKey = "symbol" | "close" | "changePct" | "ytdChangePct" | "volume" | "tradedValue";

const BASE_COLUMNS: { key: SortKey; label: string; align: "left" | "right" }[] = [
  { key: "symbol", label: "Société", align: "left" },
  { key: "close", label: "Cours", align: "right" },
  { key: "changePct", label: "Variation", align: "right" },
  { key: "ytdChangePct", label: "Depuis janv.", align: "right" },
  { key: "volume", label: "Volume", align: "right" },
  { key: "tradedValue", label: "Valeur échangée", align: "right" },
];

function SuspendedBadge() {
  return (
    <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 align-middle text-[10px] font-medium text-muted-foreground" title="Cotation suspendue par la BRVM">
      Suspendu
    </span>
  );
}

export function MarketTable({ quotes, followedIds }: { quotes: Quote[]; followedIds: string[] }) {
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("");
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [followed, setFollowed] = useState(() => new Set(followedIds));
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "symbol", dir: "asc" });

  // La variation depuis le début de l'année n'est affichée que si le BOC la fournit
  const hasYtd = quotes.some((q) => q.ytdChangePct != null);
  const COLUMNS = hasYtd ? BASE_COLUMNS : BASE_COLUMNS.filter((c) => c.key !== "ytdChangePct");
  const sectors = useMemo(() => [...new Set(quotes.map((q) => q.sector))].sort((a, b) => a.localeCompare(b, "fr")), [quotes]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = quotes.filter(
      (r) =>
        (!q || r.symbol.toLowerCase().includes(q) || r.companyName.toLowerCase().includes(q)) &&
        (!sector || r.sector === sector) &&
        (!onlyFollowed || followed.has(r.securityId)),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
      const av = a[sort.key] ?? -Infinity;
      const bv = b[sort.key] ?? -Infinity;
      return (av - bv) * dir;
    });
  }, [quotes, query, sector, onlyFollowed, followed, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "symbol" ? "asc" : "desc" }));

  const onToggled = (id: string) => (isFollowed: boolean) =>
    setFollowed((prev) => {
      const next = new Set(prev);
      if (isFollowed) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une société ou un symbole (ex. SNTS)"
            aria-label="Rechercher une société"
            className="h-10 pl-9"
          />
        </div>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 sm:w-56">
            <NativeSelect value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Filtrer par secteur">
              <option value="">Tous les secteurs</option>
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </div>
          <button
            type="button"
            aria-pressed={onlyFollowed}
            onClick={() => setOnlyFollowed((v) => !v)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm transition-colors",
              onlyFollowed ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
            )}
          >
            <Star className={cn("size-4", onlyFollowed && "fill-gold text-gold")} aria-hidden /> Favoris
            <span className="tabular text-xs text-muted-foreground">{followed.size}</span>
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {rows.length} titre(s) affiché(s) sur {quotes.length}
      </p>

      {rows.length === 0 ? (
        <EmptyState
          icon={onlyFollowed ? Star : Search}
          title={onlyFollowed ? "Aucun favori pour ce filtre" : "Aucun résultat"}
          description={onlyFollowed ? "Ajoutez des titres à vos favoris avec l'étoile pour les retrouver ici." : "Essayez un autre nom, symbole ou secteur."}
        />
      ) : (
        <>
          {/* Tableau (écrans moyens et grands) */}
          <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-2" scope="col">
                    <span className="sr-only">Favori</span>
                  </th>
                  {COLUMNS.map((c) => {
                    const active = sort.key === c.key;
                    const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                    return (
                      <th key={c.key} scope="col" className={cn("px-3 py-2.5 font-medium", c.align === "right" ? "text-right" : "text-left")} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                        <button type="button" onClick={() => toggleSort(c.key)} className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}>
                          {c.label}
                          <Icon className="size-3" aria-hidden />
                        </button>
                      </th>
                    );
                  })}
                  <th className="px-3 py-2.5 text-left font-medium" scope="col">
                    Secteur
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.securityId} className="transition-colors hover:bg-muted/30">
                    <td className="px-2">
                      <WatchButton securityId={r.securityId} symbol={r.symbol} followed={followed.has(r.securityId)} onToggled={onToggled(r.securityId)} />
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/marche/${r.symbol}`} className="group block">
                        <span className="font-semibold group-hover:text-gold-text">{r.symbol}</span>
                        {r.suspended && <SuspendedBadge />}
                        <span className="block max-w-[260px] truncate text-xs text-muted-foreground">{r.companyName}</span>
                      </Link>
                    </td>
                    <td className="tabular px-3 py-2.5 text-right font-medium">{r.close != null ? formatFCFA(r.close) : "—"}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Trend value={r.changePct} />
                    </td>
                    {hasYtd && (
                      <td className="px-3 py-2.5 text-right">
                        <Trend value={r.ytdChangePct} className="text-xs" />
                      </td>
                    )}
                    <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{r.volume != null ? formatNumber(r.volume) : "—"}</td>
                    <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{r.tradedValue != null ? formatCompactFCFA(r.tradedValue) : "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{r.sector}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Liste (mobile) */}
          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {rows.map((r) => (
              <li key={r.securityId} className="flex items-center gap-1 py-1 pr-3 pl-1">
                <WatchButton securityId={r.securityId} symbol={r.symbol} followed={followed.has(r.securityId)} onToggled={onToggled(r.securityId)} />
                <Link href={`/marche/${r.symbol}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {r.symbol}
                      {r.suspended && <SuspendedBadge />}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{r.companyName}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block text-sm font-medium">{r.close != null ? formatFCFA(r.close) : "—"}</span>
                    <Trend value={r.changePct} className="text-xs" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
