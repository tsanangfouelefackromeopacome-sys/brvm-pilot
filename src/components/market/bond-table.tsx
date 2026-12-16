"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { NativeSelect } from "@/components/forms/native-select";
import { Input } from "@/components/ui/input";
import type { BondFamily, BondIssuerType } from "@/lib/market/boc/types";
import { BOND_FAMILY_SHORT, BOND_ISSUER_LABELS, bondSlug } from "@/lib/market/bonds";
import { formatDate, formatFCFA, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BondListItem {
  symbol: string;
  name: string;
  family: BondFamily | null;
  issuerType: BondIssuerType | null;
  couponRate: number | null;
  endYear: number | null;
  referencePrice: number | null;
  accruedCoupon: number | null;
  nextCouponDate: string | null;
  nextCouponAmount: number | null;
  suspended: boolean;
  exCoupon: boolean;
  tradedLastSession: boolean;
}

type SortKey = "symbol" | "couponRate" | "endYear" | "referencePrice" | "nextCouponDate";

const COLUMNS: { key: SortKey; label: string; align: "left" | "right" }[] = [
  { key: "symbol", label: "Obligation", align: "left" },
  { key: "couponRate", label: "Taux", align: "right" },
  { key: "endYear", label: "Année de fin", align: "right" },
  { key: "referencePrice", label: "Cours de référence", align: "right" },
  { key: "nextCouponDate", label: "Prochain coupon", align: "right" },
];

const PAGE = 60;

function Badges({ b }: { b: BondListItem }) {
  return (
    <>
      {b.suspended && (
        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 align-middle text-[10px] font-medium text-muted-foreground" title="Cotation suspendue par la BRVM">
          Suspendue
        </span>
      )}
      {b.exCoupon && (
        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 align-middle text-[10px] font-medium text-muted-foreground" title="Coupon détaché : l'acheteur ne recevra pas le prochain coupon">
          Ex-coupon
        </span>
      )}
    </>
  );
}

export function BondTable({ bonds, lastSession }: { bonds: BondListItem[]; lastSession: string | null }) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState("");
  const [issuer, setIssuer] = useState("");
  const [onlyTraded, setOnlyTraded] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "symbol", dir: "asc" });
  const [shown, setShown] = useState(PAGE);

  const families = useMemo(() => [...new Set(bonds.map((b) => b.family).filter((f): f is BondFamily => f !== null))], [bonds]);
  const issuers = useMemo(() => [...new Set(bonds.map((b) => b.issuerType).filter((i): i is BondIssuerType => i !== null))], [bonds]);
  const tradedCount = useMemo(() => bonds.filter((b) => b.tradedLastSession).length, [bonds]);

  const rows = useMemo(() => {
    const q = query
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const filtered = bonds.filter(
      (b) =>
        (!q ||
          b.symbol.toLowerCase().includes(q) ||
          b.name
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .includes(q)) &&
        (!family || b.family === family) &&
        (!issuer || b.issuerType === issuer) &&
        (!onlyTraded || b.tradedLastSession),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sort.key === "symbol") return a.symbol.localeCompare(b.symbol, "fr", { numeric: true }) * dir;
      if (sort.key === "nextCouponDate") return ((a.nextCouponDate ?? "9999") < (b.nextCouponDate ?? "9999") ? -1 : a.nextCouponDate === b.nextCouponDate ? 0 : 1) * dir;
      const av = a[sort.key] ?? -Infinity;
      const bv = b[sort.key] ?? -Infinity;
      return (av - bv) * dir;
    });
  }, [bonds, query, family, issuer, onlyTraded, sort]);

  const visible = rows.slice(0, shown);
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "couponRate" || key === "referencePrice" ? "desc" : "asc" }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Rechercher un émetteur ou un code (ex. TPCI, SENEGAL, EOS.O23)"
            aria-label="Rechercher une obligation"
            className="h-10 pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="min-w-0 sm:w-52">
            <NativeSelect value={family} onChange={(e) => setFamily(e.target.value)} aria-label="Filtrer par catégorie">
              <option value="">Toutes les catégories</option>
              {families.map((f) => (
                <option key={f} value={f}>
                  {BOND_FAMILY_SHORT[f]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="min-w-0 sm:w-56">
            <NativeSelect value={issuer} onChange={(e) => setIssuer(e.target.value)} aria-label="Filtrer par type d'émetteur">
              <option value="">Tous les émetteurs</option>
              {issuers.map((i) => (
                <option key={i} value={i}>
                  {BOND_ISSUER_LABELS[i]}
                </option>
              ))}
            </NativeSelect>
          </div>
          {lastSession && tradedCount > 0 && (
            <button
              type="button"
              aria-pressed={onlyTraded}
              onClick={() => setOnlyTraded((v) => !v)}
              className={cn(
                "col-span-2 inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-sm transition-colors",
                onlyTraded ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
              )}
            >
              Échangées le {formatDate(lastSession)}
              <span className="tabular text-xs text-muted-foreground">{tradedCount}</span>
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {rows.length} obligation(s) sur {bonds.length}
      </p>

      {rows.length === 0 ? (
        <EmptyState icon={Search} title="Aucun résultat" description="Essayez un autre émetteur, code ou catégorie." />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                <tr>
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
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Coupon couru
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Catégorie
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((b) => (
                  <tr key={b.symbol} className="transition-colors hover:bg-muted/30">
                    <td className="px-3 py-2.5">
                      <Link href={`/marche/obligations/${bondSlug(b.symbol)}`} className="group block">
                        <span className="font-semibold group-hover:text-gold-text">{b.symbol}</span>
                        <Badges b={b} />
                        <span className="block max-w-[300px] truncate text-xs text-muted-foreground">{b.name}</span>
                      </Link>
                    </td>
                    <td className="tabular px-3 py-2.5 text-right">{b.couponRate != null ? `${formatNumber(b.couponRate, 2)} %` : "—"}</td>
                    <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{b.endYear ?? "—"}</td>
                    <td className="tabular px-3 py-2.5 text-right font-medium">{b.referencePrice != null ? formatFCFA(b.referencePrice) : "—"}</td>
                    <td className="tabular px-3 py-2.5 text-right text-muted-foreground">
                      {b.nextCouponDate ? formatDate(b.nextCouponDate) : "—"}
                      {b.nextCouponAmount != null && <span className="block text-xs">{formatFCFA(b.nextCouponAmount, { decimals: 2 })}</span>}
                    </td>
                    <td className="tabular px-3 py-2.5 text-right text-muted-foreground">{b.accruedCoupon != null ? formatFCFA(b.accruedCoupon, { decimals: 2 }) : "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{b.family ? BOND_FAMILY_SHORT[b.family] : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {visible.map((b) => (
              <li key={b.symbol}>
                <Link href={`/marche/obligations/${bondSlug(b.symbol)}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {b.symbol}
                      <Badges b={b} />
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{b.name}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block text-sm font-medium">{b.referencePrice != null ? formatFCFA(b.referencePrice) : "—"}</span>
                    <span className="tabular block text-xs text-muted-foreground">
                      {b.couponRate != null ? `${formatNumber(b.couponRate, 2)} %` : ""}
                      {b.couponRate != null && b.endYear ? " · " : ""}
                      {b.endYear ?? ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {rows.length > shown && (
            <div className="flex justify-center">
              <button type="button" onClick={() => setShown(rows.length)} className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted">
                Afficher les {rows.length - shown} autres obligations
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
