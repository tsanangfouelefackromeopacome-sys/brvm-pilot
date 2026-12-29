import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { InfoHint } from "@/components/common/info-hint";
import { SectionCard } from "@/components/common/section-card";
import { Trend } from "@/components/common/trend";
import { PriceChart } from "@/components/charts/price-chart";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { formatDate, formatFCFA, formatPct, todayISO } from "@/lib/format";
import {
  FUND_FAMILY_LABELS,
  FUND_PERIODICITY_LABELS,
  annualisedPct,
  fundCategoryLabel,
  fundFamily,
  isStaleNav,
  navChangePct,
  oneYearTargetDate,
  performanceSince,
  sinceOriginPct,
  ytdTargetDate,
} from "@/lib/market/funds";
import { getFundBySlug, managerHref } from "@/server/queries/funds";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getFundBySlug(slug);
  return { title: data ? `${data.fund.name} · OPCVM` : "OPCVM" };
}

export default async function FundPage({ params }: { params: Params }) {
  const { slug } = await params;
  const data = await getFundBySlug(slug);
  if (!data) notFound();
  const { fund, legalForm, manager, navs, news, siblings, siblingCount, ytdRef, yearRef, lastBreakDate } = data;

  const family = fundFamily(fund.category_code);
  const change = navChangePct(fund.nav, fund.previous_nav);
  const sinceOrigin = sinceOriginPct(fund.nav, fund.origin_value);
  const annualised = annualisedPct(fund.nav, fund.nav_date, fund.origin_value, fund.origin_date);
  const ytd = fund.nav_date ? performanceSince(fund.nav, ytdRef, ytdTargetDate(fund.nav_date), fund.periodicity, lastBreakDate) : null;
  const oneYear = fund.nav_date ? performanceSince(fund.nav, yearRef, oneYearTargetDate(fund.nav_date), fund.periodicity, lastBreakDate) : null;
  // Rupture de l'historique après une référence : on dit pourquoi la case reste vide
  const brokenSince = (ref: { date: string } | null) => (lastBreakDate && ref && lastBreakDate > ref.date ? `rupture de l'historique le ${formatDate(lastBreakDate)}` : undefined);
  const stale = isStaleNav(fund.nav_date, fund.periodicity, todayISO());
  const history = [...navs].reverse().map((n) => ({ date: n.nav_date, value: n.nav }));

  return (
    <div className="space-y-6">
      <Link data-back-link href="/marche/opcvm" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> OPCVM
      </Link>

      <header className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-gold/40 bg-gold-soft px-2 py-0.5 text-xs font-semibold tracking-wider text-gold-text">{legalForm ?? "OPCVM"}</span>
          {fund.status === "sorti" && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Absent du dernier bulletin</span>}
          {fund.status !== "sorti" && stale && <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Valeur liquidative ancienne</span>}
          <span className="text-xs text-muted-foreground">
            {FUND_FAMILY_LABELS[family]}
            {fund.periodicity && ` · VL ${FUND_PERIODICITY_LABELS[fund.periodicity]?.toLowerCase() ?? fund.periodicity}`}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{fund.name}</h1>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="tabular text-3xl font-semibold">{fund.nav != null ? formatFCFA(fund.nav, { decimals: 2 }) : "Valeur liquidative indisponible"}</p>
          <Trend value={change} className="text-sm" />
          <p className="text-xs text-muted-foreground">
            Valeur liquidative du {formatDate(fund.nav_date)}
            {fund.previous_nav_date ? `, comparée à celle du ${formatDate(fund.previous_nav_date)}` : ""} (Bulletin Officiel de la Cote)
          </p>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <SectionCard title="Caractéristiques" description="Rubrique « OPCVM » du Bulletin Officiel de la Cote">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3">
              <Item
                label="Catégorie"
                value={fundCategoryLabel(fund.category_code)}
                extra={fund.category_code ? `Code du BOC : ${fund.category_code}` : undefined}
                hint="Catégorie indiquée par le BOC : actions, obligations (court terme ou moyen et long terme), diversifié, contractuel."
              />
              <Item
                label="Forme"
                value={legalForm ?? "Non précisée"}
                hint="FCP ou SICAV d'après le nom du fonds ou la liste des SICAV agréées par l'AMF-UMOA. Le BOC ne l'indique pas toujours."
              />
              <Item label="Périodicité de la VL" value={fund.periodicity ? (FUND_PERIODICITY_LABELS[fund.periodicity] ?? fund.periodicity) : "—"} />
              <Item
                label="Valeur d'origine"
                value={fund.origin_value != null ? formatFCFA(fund.origin_value, { decimals: 2 }) : "—"}
                extra={fund.origin_date ? `le ${formatDate(fund.origin_date)}` : fund.origin_label ? fund.origin_label : undefined}
                hint="Valeur liquidative de départ du fonds, publiée par le BOC."
              />
              <Item
                label="Depuis janvier"
                value={<Trend value={ytd} showIcon={false} />}
                extra={ytd != null && ytdRef ? `depuis la VL du ${formatDate(ytdRef.date)}` : brokenSince(ytdRef)}
                hint="Évolution depuis la valeur liquidative du 31 décembre précédent (ou la dernière publiée juste avant). Vide si aucune n'a été publiée assez près de cette date, ou si la VL a été multipliée ou divisée par plus de 1,5 d'une publication à l'autre depuis (division de parts, changement d'unité ou correction du bulletin). Frais non déduits."
              />
              <Item
                label="Sur 1 an"
                value={<Trend value={oneYear} showIcon={false} />}
                extra={oneYear != null && yearRef ? `depuis la VL du ${formatDate(yearRef.date)}` : brokenSince(yearRef)}
                hint="Évolution depuis la valeur liquidative publiée un an plus tôt (ou la dernière publiée juste avant). Vide si l'historique ne remonte pas assez loin ou présente une rupture depuis. Frais non déduits."
              />
              <Item
                label="Depuis l'origine"
                value={<Trend value={sinceOrigin} showIcon={false} />}
                hint="Évolution de la valeur liquidative depuis la valeur d'origine. Frais d'entrée et de sortie non déduits."
              />
              <Item
                label="Par an en moyenne"
                value={annualised != null ? formatPct(annualised, { signed: true }) : "—"}
                hint="Performance annuelle moyenne depuis l'origine, calculée seulement quand la date d'origine est connue et date d'au moins un an."
              />
              <Item label="Valeur liquidative précédente" value={formatFCFA(fund.previous_nav, { decimals: 2 })} extra={fund.previous_nav_date ? `du ${formatDate(fund.previous_nav_date)}` : undefined} />
              <Item label="Dépositaire" value={fund.depositary_name ?? "—"} hint="Établissement qui conserve les titres du fonds et contrôle ses opérations." />
              <Item label="Dans le BOC depuis" value={fund.first_seen_on ? formatDate(fund.first_seen_on) : "Début du suivi"} />
            </dl>
          </SectionCard>

          <SectionCard
            title="Historique des valeurs liquidatives"
            description={navs.length ? `${navs.length} valeur(s) publiée(s) dans le BOC depuis le début du suivi` : "Bulletin Officiel de la Cote"}
          >
            {navs.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune valeur enregistrée pour l&apos;instant : l&apos;historique se construit à chaque nouveau bulletin.</p>
            ) : (
              <div className="space-y-4">
                {history.length >= 5 && <PriceChart data={history} label={`Valeur liquidative ${fund.name}`} height={220} />}
                <ScrollRegion label="Historique des valeurs liquidatives, tableau défilant" className="relative -mx-1 overflow-x-auto">
                  <table className="w-full min-w-[360px] text-sm">
                    <thead className="text-xs text-muted-foreground">
                      <tr className="border-b">
                        <th scope="col" className="px-1 py-2 text-left font-medium">Date</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Valeur liquidative</th>
                        <th scope="col" className="px-1 py-2 text-right font-medium">Variation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {navs.slice(0, 30).map((n, i) => (
                        <tr key={n.nav_date}>
                          <td className="px-1 py-2">{formatDate(n.nav_date)}</td>
                          <td className="tabular px-1 py-2 text-right font-medium">{formatFCFA(n.nav, { decimals: 2 })}</td>
                          <td className="px-1 py-2 text-right">
                            <Trend value={navs[i + 1] ? navChangePct(n.nav, navs[i + 1].nav) : null} showIcon={false} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollRegion>
                <p className="text-xs text-muted-foreground">
                  Les performances sur 1 an ou 3 ans seront affichées quand l&apos;historique enregistré couvrira ces durées. Les performances passées ne préjugent pas des performances futures.
                </p>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Société de gestion" description="Pour souscrire ou racheter des parts, on s'adresse à elle (pas à la bourse)">
            <p className="font-semibold">{fund.manager_name ?? "Non indiquée dans le BOC"}</p>
            {manager ? (
              <>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Agréée par l&apos;AMF-UMOA : {manager.name}
                  {manager.country ? ` (${manager.country})` : ""}
                </p>
                <Link href={managerHref(manager)} className="mt-3 inline-flex text-sm font-medium text-gold-text underline-offset-2 hover:underline">
                  Coordonnées et avis des membres
                </Link>
              </>
            ) : (
              fund.manager_name && <p className="mt-0.5 text-xs text-muted-foreground">Nom abrégé du BOC : correspondance avec la liste de l&apos;AMF-UMOA non établie.</p>
            )}
          </SectionCard>

          <SectionCard title="Actualités liées" description="Avis et communiqués qui citent ce fonds">
            {news.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun avis ni communiqué rattaché pour l&apos;instant. Ils apparaissent ici dès leur collecte.</p>
            ) : (
              <ul className="divide-y text-sm">
                {news.map((n) => (
                  <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-xs text-muted-foreground">
                      {formatDate(n.publishedAt)} · {n.sourceName}
                    </p>
                    {n.url ? (
                      <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-2 hover:text-gold-text hover:underline">
                        {n.title}
                        <ExternalLink className="ml-1 inline size-3 align-[-1px]" aria-hidden />
                        <span className="sr-only">(nouvel onglet)</span>
                      </a>
                    ) : (
                      <p className="font-medium">{n.title}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {siblings.length > 0 && (
            <SectionCard
              title="Autres fonds de la même société de gestion"
              description={siblingCount > siblings.length ? `${siblings.length} premiers sur ${siblingCount}` : undefined}
            >
              <ul className="divide-y text-sm">
                {siblings.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/marche/opcvm/${s.slug}`} className="group flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:text-gold-text">{s.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{fundCategoryLabel(s.category_code)}</span>
                      </span>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">{formatFCFA(s.nav, { decimals: 2 })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </div>
      </div>

      <Disclaimer />
    </div>
  );
}

function Item({ label, value, extra, hint }: { label: string; value: React.ReactNode; extra?: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint && <InfoHint label={label} text={hint} />}
      </dt>
      <dd className="tabular mt-0.5 font-semibold">{value}</dd>
      {extra && <dd className="text-xs text-muted-foreground">{extra}</dd>}
    </div>
  );
}
