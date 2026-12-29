import type { Metadata } from "next";
import { ExternalLink, PiggyBank, Sparkles } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/common/disclaimer";
import { EmptyState } from "@/components/common/empty-state";
import { InfoHint } from "@/components/common/info-hint";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { FundTable, type FundListRow } from "@/components/market/fund-table";
import { MarketTabs } from "@/components/market/market-tabs";
import { formatDate, formatNumber, todayISO } from "@/lib/format";
import {
  FUND_CATEGORY_LABELS,
  FUND_FAMILY_LABELS,
  FUND_FAMILY_ORDER,
  fundCategoryLabel,
  fundFamily,
  isStaleNav,
  navChangePct,
  oneYearTargetDate,
  performanceSince,
  sinceOriginPct,
  ytdTargetDate,
} from "@/lib/market/funds";
import { getFundSource, getFunds } from "@/server/queries/funds";

export const metadata: Metadata = { title: "OPCVM (FCP et SICAV) · Marché BRVM" };

const NEW_FUND_DAYS = 90;

export default async function FundsPage() {
  const [funds, source] = await Promise.all([getFunds(), getFundSource()]);
  const today = todayISO();
  const rows: FundListRow[] = funds.map((f) => ({
    slug: f.slug,
    name: f.name,
    manager: f.manager_name,
    family: fundFamily(f.category_code),
    categoryCode: f.category_code,
    categoryLabel: fundCategoryLabel(f.category_code),
    legalForm: f.legalForm,
    periodicity: f.periodicity,
    nav: f.nav,
    navDate: f.nav_date,
    changePct: navChangePct(f.nav, f.previous_nav),
    sinceOriginPct: sinceOriginPct(f.nav, f.origin_value),
    ytdPct: f.nav_date ? performanceSince(f.nav, f.ytdRef, ytdTargetDate(f.nav_date), f.periodicity, f.lastBreakDate) : null,
    yearPct: f.nav_date ? performanceSince(f.nav, f.yearRef, oneYearTargetDate(f.nav_date), f.periodicity, f.lastBreakDate) : null,
    stale: isStaleNav(f.nav_date, f.periodicity, today),
  }));
  const byFamily = FUND_FAMILY_ORDER.map((family) => ({ family, count: rows.filter((r) => r.family === family).length })).filter((x) => x.count > 0);
  const managerCount = new Set(funds.map((f) => f.manager_name).filter(Boolean)).size;
  const cutoff = new Date(Date.parse(today) - NEW_FUND_DAYS * 86_400_000).toISOString().slice(0, 10);
  // first_seen_on est vide pour les fonds du premier bulletin lu : seuls les vrais nouveaux apparaissent
  const newFunds = funds.filter((f) => f.first_seen_on && f.first_seen_on >= cutoff).sort((a, b) => (b.first_seen_on ?? "").localeCompare(a.first_seen_on ?? ""));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Marché BRVM"
        title="OPCVM : FCP et SICAV"
        description="Fonds communs de placement (FCP) et sociétés d'investissement à capital variable (SICAV) de l'UEMOA dont la valeur liquidative est publiée dans le Bulletin Officiel de la Cote, classés par catégorie."
      />
      <MarketTabs />

      {rows.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="Aucun OPCVM enregistré pour l'instant"
          description="La liste est créée automatiquement à partir du prochain Bulletin Officiel de la Cote importé (rubrique « OPCVM »), puis mise à jour à chaque bulletin : valeurs liquidatives, nouveaux fonds et fonds qui n'y figurent plus."
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Source : BRVM —{" "}
            {source?.sourceUrl && /^https:\/\//.test(source.sourceUrl) ? (
              <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
                Bulletin Officiel de la Cote{source.bocNumber ? ` n° ${source.bocNumber}` : ""} du {formatDate(source.sessionDate)}
                <ExternalLink className="ml-0.5 inline size-3 align-[-2px]" aria-hidden />
                <span className="sr-only">(PDF, nouvel onglet)</span>
              </a>
            ) : (
              `Bulletin Officiel de la Cote${source ? ` du ${formatDate(source.sessionDate)}` : ""}`
            )}
            , rubrique « OPCVM ». Chaque fonds affiche la date de sa dernière valeur liquidative : selon le fonds, elle est calculée chaque jour, chaque semaine ou chaque mois.
          </p>

          <SectionCard title="Vue d'ensemble" description="Classement selon la catégorie indiquée par le BOC pour chaque fonds">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Fonds publiés" value={formatNumber(rows.length)} />
              <Stat label="Sociétés de gestion" value={formatNumber(managerCount)} hint="Sociétés de gestion d'OPCVM (SGO) nommées dans le BOC." />
              {byFamily.map(({ family, count }) => (
                <Stat key={family} label={FUND_FAMILY_LABELS[family]} value={formatNumber(count)} />
              ))}
            </dl>
          </SectionCard>

          {newFunds.length > 0 && (
            <SectionCard title="Nouveaux OPCVM" description={`Fonds apparus dans le BOC ces ${NEW_FUND_DAYS} derniers jours`}>
              <ul className="grid gap-x-10 gap-y-1 text-sm lg:grid-cols-2">
                {newFunds.slice(0, 10).map((f) => (
                  <li key={f.id} className="flex items-start justify-between gap-3 py-1.5">
                    <Link href={`/marche/opcvm/${f.slug}`} className="group min-w-0">
                      <span className="font-semibold group-hover:text-gold-text">{f.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {fundCategoryLabel(f.category_code)}
                        {f.manager_name ? ` · ${f.manager_name}` : ""}
                      </span>
                    </Link>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground" title="Premier bulletin où il figure">
                      <Sparkles className="size-3.5 text-gold-text" aria-hidden />
                      {formatDate(f.first_seen_on)}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}

          <section aria-labelledby="liste-opcvm" className="space-y-3">
            <h2 id="liste-opcvm" className="text-base font-semibold">
              Tous les OPCVM publiés dans le BOC
            </h2>
            <FundTable funds={rows} />
          </section>
        </>
      )}

      <SectionCard
        title="Comprendre les OPCVM"
        description="Les mots du Bulletin Officiel de la Cote"
        action={
          <Link href={`/actualites/agrees?type=${encodeURIComponent("Sociétés de Gestion d'OPCVM")}`} className="text-xs font-medium text-gold-text underline-offset-2 hover:underline">
            Voir les sociétés de gestion agréées
          </Link>
        }
      >
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Term term="OPCVM">
            Organisme de placement collectif en valeurs mobilières : l&apos;épargne de nombreux investisseurs est mise en commun et placée par des professionnels en actions, obligations ou placements monétaires.
          </Term>
          <Term term="FCP et SICAV">
            Un FCP (fonds commun de placement) est une copropriété de titres : on y détient des parts. Une SICAV est une société : on en devient actionnaire. Dans les deux cas, on souscrit et on rachète à la valeur liquidative.
          </Term>
          <Term term="SICAF">
            Société d&apos;investissement à capital fixe : son nombre d&apos;actions ne varie pas et elles s&apos;échangent comme celles d&apos;une société. Le BOC ne publie aujourd&apos;hui aucune SICAF dans sa rubrique OPCVM.
          </Term>
          <Term term="Valeur liquidative (VL)">
            Valeur d&apos;une part (ou action) du fonds : valeur de tout ce que le fonds détient, divisée par le nombre de parts. Elle est calculée chaque jour, chaque semaine ou chaque mois selon le fonds.
          </Term>
          <Term term="Société de gestion (SGO) et dépositaire">
            La SGO, agréée par l&apos;AMF-UMOA, décide des placements du fonds. Le dépositaire (souvent une banque) conserve les titres et contrôle les opérations.
          </Term>
          <Term term="Souscrire et racheter">
            Les parts d&apos;un FCP ou d&apos;une SICAV ne s&apos;achètent pas en bourse : on s&apos;adresse à la SGO ou à son réseau de distribution, qui indique les frais et le montant minimum.
          </Term>
          <Term term="Catégories du BOC">
            {Object.entries(FUND_CATEGORY_LABELS)
              .map(([code, label]) => `${code} : ${label.toLowerCase()}`)
              .join(" · ")}
            . Le bulletin utilise aussi quelques codes absents de sa légende (O, M, OATC…) : ils sont affichés tels quels, sans interprétation.
          </Term>
          <Term term="Variation et performance">
            La variation compare les deux dernières valeurs liquidatives publiées. « Depuis janvier » compare la dernière à celle du 31 décembre précédent, « Sur 1 an » à celle publiée un an plus tôt, et « Depuis l&apos;origine » à la valeur de départ du fonds. Pour un fonds hebdomadaire ou mensuel, la valeur de référence est la dernière publiée avant la date visée ; si aucune n&apos;a été publiée assez près de cette date, ou si la valeur liquidative a été multipliée ou divisée par plus de 1,5 d&apos;une publication à l&apos;autre (division de parts, changement d&apos;unité ou correction du bulletin), la case reste vide plutôt que d&apos;afficher un chiffre trompeur. Les frais d&apos;entrée et de sortie ne sont pas déduits.
          </Term>
        </dl>
      </SectionCard>

      <p className="text-xs text-muted-foreground">Les performances passées ne préjugent pas des performances futures. La valeur d&apos;un fonds peut baisser comme monter.</p>
      <Disclaimer />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        {label}
        {hint && <InfoHint label={label} text={hint} />}
      </dt>
      <dd className="tabular mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}

function Term({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{term}</dt>
      <dd className="mt-0.5 text-muted-foreground">{children}</dd>
    </div>
  );
}
