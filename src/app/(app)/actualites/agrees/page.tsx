import type { Metadata } from "next";
import { ExternalLink, MapPin, Phone, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth/session";
import { simplify } from "@/lib/news/official/text";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getMarketActors } from "@/server/queries/news";

export const metadata: Metadata = { title: "Acteurs agréés · Actualités" };

type SP = Promise<{ q?: string; type?: string }>;

/** Les types les plus utiles à un épargnant sont présentés en premier. */
const TYPE_ORDER = [/intermédiation|sgi/i, /gestion de patrimoine|sgp/i, /gestion d.?o(pc|pcvm)|sgo/i, /conseil/i, /teneur|conservat/i, /banque/i];
function typeRank(label: string) {
  const i = TYPE_ORDER.findIndex((re) => re.test(label));
  return i < 0 ? TYPE_ORDER.length : i;
}

export default async function ActeursAgreesPage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const actors = await getMarketActors();
  const types = [...new Set(actors.map((a) => a.type_label))].sort((a, b) => typeRank(a) - typeRank(b) || a.localeCompare(b, "fr"));
  const type = sp.type && types.includes(sp.type) ? sp.type : undefined;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const needle = simplify(q);
  const list = actors.filter(
    (a) => (!type || a.type_label === type) && (!needle || simplify(`${a.name} ${a.country ?? ""} ${a.approval_ref ?? ""}`).includes(needle)),
  );
  const groups = types
    .map((t) => ({ type: t, items: list.filter((a) => a.type_label === t) }))
    .filter((g) => g.items.length > 0);
  const syncedAt = actors.reduce<string | null>((m, a) => (!m || a.synced_at > m ? a.synced_at : m), null);

  const href = (t: string | null) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (t) params.set("type", t);
    const qs = params.toString();
    return `/actualites/agrees${qs ? `?${qs}` : ""}`;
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
        title="Acteurs agréés par l'AMF-UMOA"
        description="Pour acheter des actions à la BRVM, on passe par une SGI agréée. Avant de confier votre argent, vérifiez que la société figure dans la liste officielle du régulateur."
      />

      <form action="/actualites/agrees" method="get" role="search" className="flex gap-2">
        {type && <input type="hidden" name="type" value={type} />}
        <label htmlFor="recherche-agrees" className="sr-only">
          Rechercher un acteur agréé
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="recherche-agrees" name="q" type="search" defaultValue={q} maxLength={60} placeholder="Nom, pays ou numéro d'agrément" className="h-10 pl-9" />
        </div>
        <Button type="submit" className="h-10">
          Rechercher
        </Button>
      </form>

      {types.length > 0 && (
        <nav aria-label="Types d'acteurs" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={href(null)} className={chip(!type)} aria-current={!type ? "page" : undefined}>
            Tous
          </Link>
          {types.map((t) => (
            <Link key={t} href={href(t)} className={chip(type === t)} aria-current={type === t ? "page" : undefined}>
              {t}
            </Link>
          ))}
        </nav>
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
        groups.map((g) => (
          <section key={g.type} aria-labelledby={`t-${simplify(g.type).replace(/ /g, "-")}`} className="space-y-3">
            <h2 id={`t-${simplify(g.type).replace(/ /g, "-")}`} className="text-sm font-semibold">
              {g.type} <span className="font-normal text-muted-foreground">· {g.items.length}</span>
            </h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {g.items.map((a) => (
                <li key={a.id} className="rounded-xl border bg-card p-4">
                  <p className="font-medium text-balance">{a.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[a.country, a.legal_form].filter(Boolean).join(" · ")}
                  </p>
                  {(a.approval_ref || a.approval_date) && (
                    <p className="mt-2 text-xs">
                      Agrément <span className="font-medium">{a.approval_ref ?? "—"}</span>
                      {a.approval_date && <span className="text-muted-foreground"> du {formatDate(a.approval_date)}</span>}
                    </p>
                  )}
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {a.head_office && (
                      <li className="flex gap-2">
                        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {a.head_office}
                      </li>
                    )}
                    {a.phone && (
                      <li className="flex gap-2">
                        <Phone className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {a.phone}
                      </li>
                    )}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Source : liste publique de l&apos;Autorité des Marchés Financiers de l&apos;UMOA
        {syncedAt && `, mise à jour le ${formatDate(syncedAt)}`}. Les personnes physiques (apporteurs d&apos;affaires) ne sont pas reprises.
        En cas de doute, vérifiez directement sur{" "}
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
