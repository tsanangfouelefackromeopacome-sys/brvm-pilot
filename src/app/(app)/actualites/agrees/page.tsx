import type { Metadata } from "next";
import { ExternalLink, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { NativeSelect } from "@/components/forms/native-select";
import { ActorCard } from "@/components/news/actor-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ACTOR_SORTS, actorTypeShort, groupByCountry, parseActorSort, sortActors, sortActorTypes, type ActorSort } from "@/lib/news/actors";
import { simplify } from "@/lib/news/official/text";
import { cn } from "@/lib/utils";
import { getActorRatings, getMarketActors } from "@/server/queries/news";
import { getSgiTariffs } from "@/server/queries/sgi-tariffs";

export const metadata: Metadata = { title: "Acteurs agréés · Actualités" };

type SP = Promise<{ q?: string; type?: string; tri?: string; pays?: string }>;

export default async function ActeursAgreesPage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const [actors, ratings, tariffs] = await Promise.all([getMarketActors(), getActorRatings(), getSgiTariffs()]);
  // Les SGI d'abord, puis les SGO, les SICAV, les SGP… (voir lib/news/actors.ts)
  const types = sortActorTypes([...new Set(actors.map((a) => a.type_label))]);
  const countries = [...new Set(actors.map((a) => a.country).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "fr"));
  const type = sp.type && types.includes(sp.type) ? sp.type : undefined;
  const country = sp.pays && countries.includes(sp.pays) ? sp.pays : undefined;
  const sort = parseActorSort(sp.tri);
  const q = (sp.q ?? "").trim().slice(0, 60);
  const needle = simplify(q);
  const list = actors.filter(
    (a) =>
      (!type || a.type_label === type) &&
      (!country || a.country === country) &&
      (!needle || simplify(`${a.name} ${a.country ?? ""} ${a.approval_ref ?? ""}`).includes(needle)),
  );
  const groups = types
    .map((t) => ({ type: t, items: sortActors(list.filter((a) => a.type_label === t), sort, ratings) }))
    .filter((g) => g.items.length > 0);
  const syncedAt = actors.reduce<string | null>((m, a) => (!m || a.synced_at > m ? a.synced_at : m), null);
  const rated = [...ratings.values()].reduce((n, r) => n + r.reviews, 0);

  const href = (change: { type?: string | null; tri?: ActorSort }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (country) params.set("pays", country);
    const t = change.type === undefined ? type : change.type;
    if (t) params.set("type", t);
    const s = change.tri ?? sort;
    if (s !== "nom") params.set("tri", s);
    const qs = params.toString();
    return `/actualites/agrees${qs ? `?${qs}` : ""}`;
  };
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );
  const cards = (items: typeof list) => (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {items.map((a) => (
        <li key={a.id}>
          <ActorCard actor={a} rating={ratings.get(a.id) ?? null} syncedAt={syncedAt} tariff={tariffs.get(a.id) ?? null} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Actualités"
        title="Acteurs agréés par l'AMF-UMOA"
        description="Pour acheter des actions à la BRVM, on passe par une SGI agréée ; pour confier son épargne à un fonds, par une SGO. Touchez un acteur pour voir ses coordonnées et les avis des membres."
      />

      <form action="/actualites/agrees" method="get" role="search" className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
        {type && <input type="hidden" name="type" value={type} />}
        {sort !== "nom" && <input type="hidden" name="tri" value={sort} />}
        <label htmlFor="recherche-agrees" className="sr-only">
          Rechercher un acteur agréé
        </label>
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="recherche-agrees" name="q" type="search" defaultValue={q} maxLength={60} placeholder="Nom, pays ou numéro d'agrément" className="h-10 pl-9" />
        </div>
        <NativeSelect name="pays" defaultValue={country ?? ""} aria-label="Pays">
          <option value="">Tous les pays</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" className="h-10">
          Rechercher
        </Button>
      </form>

      {types.length > 0 && (
        <div className="space-y-3">
          <nav aria-label="Types d'acteurs" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            <Link href={href({ type: null })} className={chip(!type)} aria-current={!type ? "page" : undefined}>
              Tous
            </Link>
            {types.map((t) => (
              <Link key={t} href={href({ type: t })} className={chip(type === t)} aria-current={type === t ? "page" : undefined} title={t}>
                {actorTypeShort(t)}
              </Link>
            ))}
          </nav>
          <nav aria-label="Classer les acteurs" className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Classer par :</span>
            {(Object.keys(ACTOR_SORTS) as ActorSort[]).map((s) => (
              <Link key={s} href={href({ tri: s })} className={chip(sort === s)} aria-current={sort === s ? "true" : undefined}>
                {ACTOR_SORTS[s]}
              </Link>
            ))}
          </nav>
          {sort === "note" && rated === 0 && (
            <p className="text-xs text-muted-foreground">Aucun membre n&apos;a encore donné de note : soyez le premier, le classement se construira avec vos avis.</p>
          )}
        </div>
      )}

      {groups.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={actors.length === 0 ? "Liste en cours de chargement" : "Aucun acteur trouvé"}
          description={
            actors.length === 0
              ? "La liste officielle est téléchargée automatiquement chaque matin depuis le site de l'AMF-UMOA."
              : "Aucun acteur agréé ne correspond à cette recherche. Une société absente de la liste doit vous inciter à la prudence."
          }
        />
      ) : (
        groups.map((g) => {
          const id = `t-${simplify(g.type).replace(/ /g, "-")}`;
          return (
            <section key={g.type} aria-labelledby={id} className="space-y-3">
              <h2 id={id} className="text-sm font-semibold">
                {g.type} <span className="font-normal text-muted-foreground">· {g.items.length}</span>
              </h2>
              {sort === "pays"
                ? groupByCountry(g.items).map((c) => (
                    <div key={c.country} className="space-y-2">
                      <h3 className="text-xs font-medium text-muted-foreground">
                        {c.country} · {c.items.length}
                      </h3>
                      {cards(c.items)}
                    </div>
                  ))
                : cards(g.items)}
            </section>
          );
        })
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Source : liste publique de l&apos;Autorité des Marchés Financiers de l&apos;UMOA
        {syncedAt && `, mise à jour le ${formatDate(syncedAt)}`}. Les personnes physiques (apporteurs d&apos;affaires) ne sont pas reprises.
        Les notes et commentaires sont ceux des membres de BRVM PILOT. En cas de doute, vérifiez directement sur{" "}
        <a
          href="https://www.amf-umoa.org/pratique/verification/agrement"
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1 text-gold-text hover:underline"
        >
          le site de l&apos;AMF-UMOA <ExternalLink className="size-3" aria-hidden />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
        . BRVM PILOT n&apos;est ni une SGI ni un conseiller agréé.
      </p>
    </div>
  );
}
