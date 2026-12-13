import type { Metadata } from "next";
import { Building2, ExternalLink, Globe, Mail, MapPin, Phone, Search } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/session";
import { simplify } from "@/lib/news/official/text";
import { formatDate, formatNumber, formatPct, trendClass } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLatestQuotes } from "@/server/queries/market";
import { getListedCompaniesDirectory } from "@/server/queries/news";

export const metadata: Metadata = { title: "Sociétés cotées · Actualités" };

type SP = Promise<{ q?: string; pays?: string; secteur?: string }>;

export default async function SocietesCoteesPage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const [companies, quotes] = await Promise.all([getListedCompaniesDirectory(), getLatestQuotes()]);
  const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]));

  const countries = [...new Set(companies.map((c) => c.country))].sort((a, b) => a.localeCompare(b, "fr"));
  const sectors = [...new Set(companies.map((c) => c.sector))].sort((a, b) => a.localeCompare(b, "fr"));
  const country = sp.pays && countries.includes(sp.pays) ? sp.pays : undefined;
  const sector = sp.secteur && sectors.includes(sp.secteur) ? sp.secteur : undefined;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const needle = simplify(q);

  const list = companies.filter(
    (c) =>
      (!country || c.country === country) &&
      (!sector || c.sector === sector) &&
      (!needle || simplify(`${c.name} ${c.symbol ?? ""} ${c.sector} ${c.country}`).includes(needle)),
  );

  const href = (next: { pays?: string | null; secteur?: string | null }) => {
    const params = new URLSearchParams();
    const p = next.pays === undefined ? country : next.pays;
    const s = next.secteur === undefined ? sector : next.secteur;
    if (q) params.set("q", q);
    if (p) params.set("pays", p);
    if (s) params.set("secteur", s);
    const qs = params.toString();
    return `/actualites/societes${qs ? `?${qs}` : ""}`;
  };
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Actualités"
        title="Sociétés cotées à la BRVM"
        description={`${companies.length} sociétés : secteur, pays, dernier cours officiel, coordonnées publiées par la BRVM et annonces officielles des 12 derniers mois.`}
      />

      <form action="/actualites/societes" method="get" role="search" className="flex gap-2">
        {country && <input type="hidden" name="pays" value={country} />}
        {sector && <input type="hidden" name="secteur" value={sector} />}
        <label htmlFor="recherche-societes" className="sr-only">
          Rechercher une société
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="recherche-societes" name="q" type="search" defaultValue={q} maxLength={60} placeholder="Nom ou symbole (ex. : Sonatel, SNTS)" className="h-10 pl-9" />
        </div>
        <Button type="submit" className="h-10">
          Rechercher
        </Button>
      </form>

      <div className="space-y-2">
        <nav aria-label="Pays" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={href({ pays: null })} className={chip(!country)} aria-current={!country ? "page" : undefined}>
            Tous les pays
          </Link>
          {countries.map((c) => (
            <Link key={c} href={href({ pays: c })} className={chip(country === c)} aria-current={country === c ? "page" : undefined}>
              {c}
            </Link>
          ))}
        </nav>
        <nav aria-label="Secteurs" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={href({ secteur: null })} className={chip(!sector)} aria-current={!sector ? "page" : undefined}>
            Tous les secteurs
          </Link>
          {sectors.map((s) => (
            <Link key={s} href={href({ secteur: s })} className={chip(sector === s)} aria-current={sector === s ? "page" : undefined}>
              {s}
            </Link>
          ))}
        </nav>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Building2} title="Aucune société" description="Aucune société ne correspond à cette recherche." />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((c) => {
            const quote = c.symbol ? quoteBySymbol.get(c.symbol) : undefined;
            return (
              <li key={c.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-balance">
                      {c.symbol ? (
                        <Link href={`/marche/${c.symbol}`} className="hover:underline">
                          {c.name}
                        </Link>
                      ) : (
                        c.name
                      )}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {c.symbol && <span className="font-medium text-foreground">{c.symbol}</span>}
                      {c.symbol && " · "}
                      {c.sector} · {c.country}
                    </p>
                  </div>
                  {quote?.close != null && (
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums">{formatNumber(quote.close)} FCFA</p>
                      <p className={cn("text-xs tabular-nums", trendClass(quote.changePct))}>
                        {quote.changePct != null ? formatPct(quote.changePct, { signed: true }) : "—"}
                        {quote.isDemo && <span className="text-muted-foreground"> (démo)</span>}
                      </p>
                    </div>
                  )}
                </div>

                {(c.head_office || c.phone || c.email || c.website) && (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {c.head_office && (
                      <li className="flex gap-2">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {c.head_office}
                      </li>
                    )}
                    {c.phone && (
                      <li className="flex gap-2">
                        <Phone className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {c.phone}
                      </li>
                    )}
                    {c.email && (
                      <li className="flex gap-2">
                        <Mail className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        <a href={`mailto:${c.email}`} className="break-all hover:underline">
                          {c.email}
                        </a>
                      </li>
                    )}
                    {c.website && (
                      <li className="flex gap-2">
                        <Globe className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all hover:underline">
                          {c.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                        </a>
                      </li>
                    )}
                  </ul>
                )}

                <div className="mt-auto space-y-2 border-t pt-3 text-xs">
                  {c.lastAnnouncement ? (
                    <p className="text-muted-foreground">
                      Dernière annonce ({formatDate(c.lastAnnouncement.published_at)}) :{" "}
                      <span className="text-foreground">{c.lastAnnouncement.title}</span>
                      {c.announcements > 1 && ` · ${c.announcements} annonces en 12 mois`}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">Aucune annonce officielle collectée sur les 12 derniers mois.</p>
                  )}
                  <p className="flex flex-wrap gap-x-4 gap-y-1">
                    {c.symbol && (
                      <Link href={`/marche/${c.symbol}`} className="text-gold-text hover:underline">
                        Fiche et historique
                      </Link>
                    )}
                    {c.announcements > 0 && c.symbol && (
                      <Link href={`/actualites?societe=${c.symbol}`} className="text-gold-text hover:underline">
                        Toutes ses annonces
                      </Link>
                    )}
                    {c.brvm_url && (
                      <a href={c.brvm_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-gold-text hover:underline">
                        Page officielle BRVM <ExternalLink className="size-3" aria-hidden />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Cours : Bulletin Officiel de la Cote publié par la BRVM après chaque séance. Coordonnées et annonces : site officiel brvm.org, mis à jour
        automatiquement. Vérifiez toujours une information importante sur la source officielle avant de prendre une décision.
      </p>
    </div>
  );
}
