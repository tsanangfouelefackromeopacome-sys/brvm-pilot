"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { Trend } from "@/components/common/trend";
import { NativeSelect } from "@/components/forms/native-select";
import { Input } from "@/components/ui/input";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { formatDate, formatFCFA } from "@/lib/format";
import { FUND_FAMILY_LABELS, FUND_FAMILY_ORDER, FUND_PERIODICITY_LABELS, type FundFamily, type FundLegalForm } from "@/lib/market/funds";
import { cn } from "@/lib/utils";

export interface FundListRow {
  slug: string;
  name: string;
  manager: string | null;
  family: FundFamily;
  categoryCode: string | null;
  categoryLabel: string;
  legalForm: FundLegalForm | null;
  periodicity: string | null;
  nav: number | null;
  navDate: string | null;
  changePct: number | null;
  sinceOriginPct: number | null;
  ytdPct: number | null;
  yearPct: number | null;
  stale: boolean;
}

type SortKey = "name" | "nav" | "changePct" | "ytdPct" | "yearPct" | "sinceOriginPct" | "navDate";

const COLUMNS: { key: SortKey; label: string; align: "left" | "right"; hint?: string }[] = [
  { key: "name", label: "Fonds", align: "left" },
  { key: "nav", label: "Valeur liquidative", align: "right" },
  { key: "navDate", label: "Date de la VL", align: "right" },
  { key: "changePct", label: "Variation", align: "right", hint: "Depuis la valeur liquidative précédente publiée dans le BOC" },
  { key: "ytdPct", label: "Depuis janvier", align: "right", hint: "Depuis la valeur liquidative du 31 décembre précédent (BOC)" },
  { key: "yearPct", label: "Sur 1 an", align: "right", hint: "Depuis la valeur liquidative publiée un an plus tôt (BOC)" },
  { key: "sinceOriginPct", label: "Depuis l'origine", align: "right", hint: "Depuis la valeur d'origine du fonds publiée dans le BOC" },
];

const PAGE = 60;

const simplify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function StaleBadge() {
  return (
    <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 align-middle text-[10px] font-medium whitespace-nowrap text-muted-foreground" title="Valeur liquidative ancienne au regard de sa périodicité de publication">
      VL ancienne
    </span>
  );
}

export function FundTable({ funds }: { funds: FundListRow[] }) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<FundFamily | "">("");
  const [form, setForm] = useState("");
  const [periodicity, setPeriodicity] = useState("");
  const [manager, setManager] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "name", dir: "asc" });
  const [shown, setShown] = useState(PAGE);

  const families = useMemo(() => FUND_FAMILY_ORDER.map((f) => ({ family: f, count: funds.filter((x) => x.family === f).length })).filter((f) => f.count > 0), [funds]);
  const managers = useMemo(() => [...new Set(funds.map((f) => f.manager).filter((m): m is string => Boolean(m)))].sort((a, b) => a.localeCompare(b, "fr")), [funds]);
  const periodicities = useMemo(() => Object.keys(FUND_PERIODICITY_LABELS).filter((p) => funds.some((f) => f.periodicity === p)), [funds]);
  const hasSicav = funds.some((f) => f.legalForm === "SICAV");
  const hasUnknownForm = funds.some((f) => f.legalForm === null);

  const rows = useMemo(() => {
    const q = simplify(query.trim());
    const filtered = funds.filter(
      (f) =>
        (!q || simplify(`${f.name} ${f.manager ?? ""}`).includes(q)) &&
        (!family || f.family === family) &&
        (!form || (form === "nc" ? f.legalForm === null : f.legalForm === form)) &&
        (!periodicity || f.periodicity === periodicity) &&
        (!manager || f.manager === manager),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sort.key === "name") return a.name.localeCompare(b.name, "fr", { numeric: true }) * dir;
      if (sort.key === "navDate") return (a.navDate ?? "").localeCompare(b.navDate ?? "") * dir;
      // Valeurs manquantes toujours en fin de liste
      const av = a[sort.key];
      const bv = b[sort.key];
      if (av == null || bv == null) return av == null && bv == null ? 0 : av == null ? 1 : -1;
      return (av - bv) * dir;
    });
  }, [funds, query, family, form, periodicity, manager, sort]);

  const visible = rows.slice(0, shown);
  const toggleSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Catégorie de fonds" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <button type="button" aria-pressed={family === ""} onClick={() => (setFamily(""), setShown(PAGE))} className={chip(family === "")}>
          Toutes <span className="tabular text-muted-foreground">{funds.length}</span>
        </button>
        {families.map(({ family: f, count }) => (
          <button key={f} type="button" aria-pressed={family === f} onClick={() => (setFamily(f), setShown(PAGE))} className={chip(family === f)}>
            {FUND_FAMILY_LABELS[f]} <span className="tabular text-muted-foreground">{count}</span>
          </button>
        ))}
      </div>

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
            placeholder="Rechercher un fonds ou une société de gestion"
            aria-label="Rechercher un OPCVM"
            className="h-10 pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="col-span-2 min-w-0 sm:w-56">
            <NativeSelect value={manager} onChange={(e) => (setManager(e.target.value), setShown(PAGE))} aria-label="Filtrer par société de gestion">
              <option value="">Toutes les SGO</option>
              {managers.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="min-w-0 sm:w-40">
            <NativeSelect value={form} onChange={(e) => (setForm(e.target.value), setShown(PAGE))} aria-label="Filtrer par forme : FCP ou SICAV">
              <option value="">FCP et SICAV</option>
              <option value="FCP">FCP</option>
              {hasSicav && <option value="SICAV">SICAV</option>}
              {hasUnknownForm && <option value="nc">Forme non précisée</option>}
            </NativeSelect>
          </div>
          <div className="min-w-0 sm:w-44">
            <NativeSelect value={periodicity} onChange={(e) => (setPeriodicity(e.target.value), setShown(PAGE))} aria-label="Filtrer par périodicité de la valeur liquidative">
              <option value="">Toutes périodicités</option>
              {periodicities.map((p) => (
                <option key={p} value={p}>
                  VL {FUND_PERIODICITY_LABELS[p].toLowerCase()}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {rows.length} fonds sur {funds.length}
      </p>

      {rows.length === 0 ? (
        <EmptyState icon={Search} title="Aucun résultat" description="Essayez un autre nom, une autre catégorie ou une autre société de gestion." />
      ) : (
        <>
          <ScrollRegion label="Liste des OPCVM, tableau défilant" className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                <tr>
                  {COLUMNS.map((c) => {
                    const active = sort.key === c.key;
                    const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                    return (
                      <th key={c.key} scope="col" className={cn("px-3 py-2.5 font-medium", c.align === "right" ? "text-right" : "text-left")} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                        <button type="button" onClick={() => toggleSort(c.key)} title={c.hint} className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}>
                          {c.label}
                          <Icon className="size-3" aria-hidden />
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="px-3 py-2.5 text-left font-medium">
                    Catégorie
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((f) => (
                  <tr key={f.slug} className="transition-colors hover:bg-muted/30">
                    <td className="px-3 py-2.5">
                      <Link href={`/marche/opcvm/${f.slug}`} className="group block">
                        <span className="font-semibold group-hover:text-gold-text">{f.name}</span>
                        {f.stale && <StaleBadge />}
                        <span className="block max-w-[320px] truncate text-xs text-muted-foreground">
                          {f.legalForm ?? "Forme non précisée"}
                          {f.manager ? ` · ${f.manager}` : ""}
                        </span>
                      </Link>
                    </td>
                    <td className="tabular px-3 py-2.5 text-right font-medium whitespace-nowrap">{formatFCFA(f.nav, { decimals: 2 })}</td>
                    <td className="tabular px-3 py-2.5 text-right whitespace-nowrap text-muted-foreground">
                      {formatDate(f.navDate)}
                      {f.periodicity && <span className="block text-xs">{FUND_PERIODICITY_LABELS[f.periodicity]}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <Trend value={f.changePct} showIcon={false} />
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <Trend value={f.ytdPct} showIcon={false} />
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <Trend value={f.yearPct} showIcon={false} />
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <Trend value={f.sinceOriginPct} showIcon={false} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">{f.categoryLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRegion>

          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {visible.map((f) => (
              <li key={f.slug}>
                <Link href={`/marche/opcvm/${f.slug}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {f.name}
                      {f.stale && <StaleBadge />}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {f.categoryLabel}
                      {f.manager ? ` · ${f.manager}` : ""}
                    </span>
                    {(f.ytdPct != null || f.yearPct != null) && (
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
                        <span>
                          Depuis janv. <Trend value={f.ytdPct} showIcon={false} className="text-[11px]" />
                        </span>
                        <span>
                          Sur 1 an <Trend value={f.yearPct} showIcon={false} className="text-[11px]" />
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block text-sm font-medium whitespace-nowrap">{formatFCFA(f.nav, { decimals: 2 })}</span>
                    <span className="block text-xs">
                      <Trend value={f.changePct} showIcon={false} className="text-xs" />
                    </span>
                    <span className="tabular block text-[11px] text-muted-foreground">{formatDate(f.navDate)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {rows.length > shown && (
            <div className="flex justify-center">
              <button type="button" onClick={() => setShown(rows.length)} className="rounded-lg border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted">
                Afficher les {rows.length - shown} autres fonds
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
