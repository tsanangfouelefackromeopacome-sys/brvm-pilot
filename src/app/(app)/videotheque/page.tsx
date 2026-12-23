import type { Metadata } from "next";
import { Clapperboard, GraduationCap, MonitorPlay, Search } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { EssentielLock } from "@/components/subscription/essentiel-lock";
import { Pagination } from "@/components/common/pagination";
import { VideoCard } from "@/components/videos/video-card";
import { VideoCourse } from "@/components/videos/video-course";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPlanAccess } from "@/lib/access/plan-access";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { COMMUNITY_LINKS, FOUNDER } from "@/lib/founder";
import { cn } from "@/lib/utils";
import { VIDEO_THEMES, type VideoTheme } from "@/lib/videos/youtube";
import { getVideoCourses, getVideoLibrary, VIDEO_PAGE_SIZE, type LibraryVideo } from "@/server/queries/videos";

export const metadata: Metadata = { title: "Vidéos BRVM" };

type SP = Promise<{ theme?: string; q?: string; pf?: string; pa?: string }>;

const page = (v: string | undefined) => Math.max(1, Math.min(200, Number(v) || 1));
const YOUTUBE = COMMUNITY_LINKS.find((l) => l.label === "YouTube");

export default async function VideothequePage({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const access = await getPlanAccess(await createClient());
  if (!access.allowed && access.essentielPlan) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Apprendre" title="Vidéos BRVM" description="Toutes les vidéos YouTube qui parlent de la BRVM, réunies au même endroit, classées par thème et à regarder sans quitter l'application." />
        <EssentielLock feature="La rubrique Vidéos BRVM" plan={access.essentielPlan} />
      </div>
    );
  }
  const sp = await searchParams;
  const theme = sp.theme && sp.theme in VIDEO_THEMES ? (sp.theme as VideoTheme) : undefined;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const founderPage = page(sp.pf);
  const othersPage = page(sp.pa);
  const filtered = Boolean(theme || q);
  const [{ founder, others, themeCounts, total }, courses] = await Promise.all([
    getVideoLibrary({ theme, q, founderPage, othersPage }),
    // Les parcours s'affichent sur la vue d'ensemble, pas pendant une recherche ou un filtre
    filtered ? Promise.resolve([]) : getVideoCourses(),
  ]);

  const href = (change: { theme?: string | null; pf?: number; pa?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const t = change.theme === undefined ? theme : change.theme;
    if (t) params.set("theme", t);
    // Changer de thème revient à la première page de chaque bloc
    const pf = change.theme !== undefined ? 1 : (change.pf ?? founderPage);
    const pa = change.theme !== undefined ? 1 : (change.pa ?? othersPage);
    if (pf > 1) params.set("pf", String(pf));
    if (pa > 1) params.set("pa", String(pa));
    const qs = params.toString();
    return `/videotheque${qs ? `?${qs}` : ""}`;
  };
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
      active ? "border-gold bg-gold-soft text-gold-text" : "hover:bg-muted",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Apprendre"
        title="Vidéos BRVM"
        description="Toutes les vidéos YouTube qui parlent de la BRVM, réunies au même endroit et classées par thème. Elles se regardent ici, sans quitter l'application. La liste est mise à jour automatiquement chaque heure."
      />

      <form action="/videotheque" method="get" role="search" className="flex gap-2">
        {theme && <input type="hidden" name="theme" value={theme} />}
        <label htmlFor="recherche-videos" className="sr-only">
          Rechercher une vidéo
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="recherche-videos" name="q" type="search" defaultValue={q} maxLength={80} placeholder="Ex. dividendes, Sonatel, SGI" className="h-10 pl-9" />
        </div>
        <Button type="submit" className="h-10">
          Rechercher
        </Button>
      </form>

      <nav aria-label="Thèmes des vidéos" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Link href={href({ theme: null })} className={chip(!theme)} aria-current={!theme ? "page" : undefined}>
          Tous les thèmes <span className="text-muted-foreground tabular-nums">{total}</span>
        </Link>
        {themeCounts
          .filter((t) => t.count > 0 || t.code === theme)
          .map((t) => (
            <Link
              key={t.code}
              href={href({ theme: t.code })}
              className={chip(theme === t.code)}
              aria-current={theme === t.code ? "page" : undefined}
              title={VIDEO_THEMES[t.code].hint}
            >
              {VIDEO_THEMES[t.code].label} <span className="text-muted-foreground tabular-nums">{t.count}</span>
            </Link>
          ))}
      </nav>
      {theme && <p className="-mt-3 text-xs text-muted-foreground">{VIDEO_THEMES[theme].hint}</p>}

      <Block
        id="videos-fondateur"
        title={`Les vidéos de ${FOUNDER.shortName}`}
        subtitle="Fondateur de BRVM PILOT, sur sa chaîne YouTube"
        data={founder}
        current={founderPage}
        href={(p) => `${href({ pf: p })}#videos-fondateur`}
        empty={
          filtered
            ? "Aucune de ses vidéos ne correspond à ce thème ou à cette recherche."
            : "Ses vidéos apparaîtront ici automatiquement dès la prochaine mise à jour."
        }
        extra={
          YOUTUBE && (
            <a href={YOUTUBE.href} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-gold-text hover:underline">
              S&apos;abonner à {YOUTUBE.handle} <span className="sr-only">(nouvel onglet)</span>
            </a>
          )
        }
      />

      {courses.length > 0 && (
        <section id="parcours" aria-labelledby="parcours-titre" className="scroll-mt-20 space-y-3">
          <div>
            <h2 id="parcours-titre" className="flex items-center gap-2 font-heading text-lg font-semibold">
              <GraduationCap className="size-5 text-gold-text" aria-hidden /> Pour bien débuter : les parcours de référence
            </h2>
            <p className="text-xs text-muted-foreground">
              Des playlists d&apos;initiation de chaînes reconnues sur la BRVM, à suivre dans l&apos;ordre, comme des leçons.
            </p>
          </div>
          <div className="space-y-4">
            {courses.map((c) => (
              <VideoCourse key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}

      <Block
        id="autres-videos"
        title="Les autres vidéos sur la BRVM"
        subtitle="Publiées par d'autres chaînes, de la plus récente à la plus ancienne"
        data={others}
        current={othersPage}
        href={(p) => `${href({ pa: p })}#autres-videos`}
        empty={
          filtered
            ? "Aucune autre vidéo ne correspond à ce thème ou à cette recherche."
            : "Les vidéos d'autres chaînes apparaîtront ici au fur et à mesure qu'elles sont trouvées."
        }
      />

      <p className="text-xs leading-relaxed text-muted-foreground">
        Vidéos publiques hébergées par YouTube et lues dans son lecteur officiel. Elles sont retenues automatiquement parce
        qu&apos;elles parlent de la BRVM ; leurs auteurs restent seuls responsables de leurs propos, qui ne constituent pas une
        recommandation d&apos;investissement. Une vidéo hors sujet ?{" "}
        <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">
          Signalez-la
        </Link>
        .
      </p>
    </div>
  );
}

function Block({
  id,
  title,
  subtitle,
  data,
  current,
  href,
  empty,
  extra,
}: {
  id: string;
  title: string;
  subtitle: string;
  data: { items: LibraryVideo[]; total: number };
  current: number;
  href: (page: number) => string;
  empty: string;
  extra?: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="scroll-mt-20 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={`${id}-titre`} className="font-heading text-lg font-semibold">
            {title} <span className="text-sm font-normal text-muted-foreground tabular-nums">· {data.total}</span>
          </h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {extra}
      </div>
      {data.items.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((v) => (
            <li key={v.id}>
              <VideoCard video={v} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={id === "videos-fondateur" ? MonitorPlay : Clapperboard} title="Pas encore de vidéo ici" description={empty} />
      )}
      <Pagination page={current} pages={Math.max(1, Math.ceil(data.total / VIDEO_PAGE_SIZE))} href={href} label={`Pagination : ${title}`} />
    </section>
  );
}
