import type { Metadata } from "next";
import { BookA, Brain, Crown, Image as ImageIcon, Lightbulb, Quote as QuoteIcon, Sparkles } from "lucide-react";
import Link from "next/link";
import { Markdown } from "@/components/common/markdown";
import { EbookPromo } from "@/components/commerce/ebook-promo";
import { ContentActions } from "@/components/inspiration/content-actions";
import { PreferenceSwitch } from "@/components/inspiration/preference-switch";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { VideoLink } from "@/components/inspiration/video-link";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { WEEKLY_CALENDAR, displayAuthor } from "@/lib/content/constants";
import { quotePagePath } from "@/lib/content/founder";
import { formatDateLong, todayISO } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { cn } from "@/lib/utils";
import { parseNotificationPreferences } from "@/lib/validation/profile";
import { EBOOK_SLUG, getProduct } from "@/server/queries/commerce";
import { getFavoriteIds, getLatestPostsByCategory, getPostOfTheDay, getQuoteOfTheDay, isoWeekday, resolveVideos } from "@/server/queries/content";

export const metadata: Metadata = { title: "BRVM Inspiration" };

function plain(markdown: string) {
  return markdown.replace(/[#*_>`]/g, "").replace(/\n{2,}/g, "\n").trim();
}

export default async function InspirationPage() {
  const { profile } = await requireUser();
  const today = todayISO();
  const weekday = isoWeekday(today);
  const [quote, post, latest, favPosts, favQuotes, ebook] = await Promise.all([
    getQuoteOfTheDay(today),
    getPostOfTheDay(today),
    getLatestPostsByCategory(["conseil_investisseur", "saviez_vous", "conseil_opulence"], today),
    getFavoriteIds("inspiration_post"),
    getFavoriteIds("quote"),
    getProduct(EBOOK_SLUG),
  ]);
  const videoFor = await resolveVideos([quote?.video_id, post?.video_id, ...Object.values(latest).map((p) => p.video_id)]);
  const prefs = parseNotificationPreferences(profile.notification_preferences);
  const theme = WEEKLY_CALENDAR.find((d) => d.day === weekday)!;
  const author = quote ? displayAuthor(quote) : null;

  const cards = [
    { code: "conseil_investisseur", icon: Lightbulb, label: "Conseil de l'investisseur" },
    { code: "saviez_vous", icon: Brain, label: "Le saviez-vous ?" },
    { code: "conseil_opulence", icon: Crown, label: "Conseil de Roméo Pacôme Tsanang" },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Citation du jour */}
        <section className="relative flex flex-col justify-center overflow-hidden rounded-2xl border border-gold/30 bg-card p-6 sm:p-8 lg:col-span-3">
          <div className="hero-glow pointer-events-none absolute inset-0 opacity-70" aria-hidden />
          <div className="relative">
            <p className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-gold-text uppercase">
              <QuoteIcon className="size-4" aria-hidden /> Citation du jour · {formatDateLong(today)}
            </p>
            {quote ? (
              <>
                <blockquote className="mt-5 text-2xl leading-snug font-semibold tracking-tight sm:text-[28px]">
                  <Link href={quotePagePath(quote.id)} className="hover:text-gold-text">
                    « {quote.text} »
                  </Link>
                </blockquote>
                <QuoteSignature quote={quote} className="mt-4" />
                <Link href={quotePagePath(quote.id)} className={buttonVariants({ variant: "outline", size: "sm", className: "mt-5" })}>
                  <ImageIcon aria-hidden /> Voir l&apos;image à partager
                </Link>
                <ContentActions
                  className="mt-4"
                  entityType="quote"
                  entityId={quote.id}
                  text={`« ${quote.text} »${author ? ` — ${author}` : ""}`}
                  shareUrl={siteUrl(`/partage/citation/${quote.id}`)}
                  isFavorite={favQuotes.has(quote.id)}
                />
                <VideoLink video={videoFor(quote.video_id, { fallback: true })} className="mt-4 sm:max-w-md" />
              </>
            ) : (
              <p className="mt-5 text-muted-foreground">Aucune citation n'est disponible aujourd'hui.</p>
            )}
          </div>
        </section>

        {/* Semaine éditoriale */}
        <section className="rounded-2xl border bg-card p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold">Le programme de la semaine</h2>
          <ol className="mt-4 space-y-1.5">
            {WEEKLY_CALENDAR.map((d) => (
              <li
                key={d.day}
                aria-current={d.day === weekday ? "date" : undefined}
                className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm", d.day === weekday ? "bg-gold-soft text-foreground" : "text-muted-foreground")}
              >
                <span className={cn("w-9 text-xs font-semibold", d.day === weekday && "text-gold-text")}>{d.short}</span>
                <span className="flex-1">{d.theme}</span>
                {d.day === weekday && <span className="text-[10px] font-medium tracking-wider text-gold-text uppercase">Aujourd'hui</span>}
              </li>
            ))}
          </ol>
          <div className="mt-5 border-t pt-4">
            <PreferenceSwitch prefKey="citation_du_jour" checked={prefs.citation_du_jour} label="Notification quotidienne" description="Recevoir chaque matin la citation du jour." />
          </div>
        </section>
      </div>

      {/* Publication du jour */}
      <section className="rounded-2xl border bg-card p-6 sm:p-8">
        <p className="flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-gold-text uppercase">
          <Sparkles className="size-4" aria-hidden /> {theme.label} · {theme.theme}
        </p>
        {post ? (
          <article className="mt-4">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{post.title}</h2>
            <div className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
              <Markdown content={post.body} />
            </div>
            {post.author_verified && post.author_name && <p className="mt-3 text-sm text-muted-foreground">— {post.author_name}</p>}
            <ContentActions
              className="mt-5"
              entityType="inspiration_post"
              entityId={post.id}
              text={`${post.title}\n\n${plain(post.body)}`}
              shareUrl={siteUrl(`/partage/publication/${post.id}`)}
              isFavorite={favPosts.has(post.id)}
            />
            <VideoLink video={videoFor(post.video_id)} className="mt-4 sm:max-w-md" />
          </article>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            La publication « {theme.theme} » du jour n'est pas encore disponible. Retrouvez les précédentes dans les{" "}
            <Link href="/inspiration/archives" className="text-gold-text underline underline-offset-2 hover:decoration-2">
              archives
            </Link>
            .
          </p>
        )}
        {theme.code === "lexique" && (
          <Link href="/inspiration/lexique" className="mt-4 inline-flex items-center gap-1.5 text-sm text-gold-text hover:underline">
            <BookA className="size-4" /> Ouvrir le lexique complet
          </Link>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-3">
        {cards.map((c) => {
          const p = latest[c.code];
          return (
            <section key={c.code} className="flex flex-col rounded-2xl border bg-card p-5">
              <p className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-gold-text uppercase">
                <c.icon className="size-3.5" aria-hidden /> {c.label}
              </p>
              {p ? (
                <>
                  <h3 className="mt-3 text-[15px] font-semibold">{p.title}</h3>
                  <p className="mt-2 line-clamp-5 flex-1 text-sm leading-relaxed text-muted-foreground">{plain(p.body)}</p>
                  <ContentActions
                    className="mt-4"
                    entityType="inspiration_post"
                    entityId={p.id}
                    text={`${p.title}\n\n${plain(p.body)}`}
                    shareUrl={siteUrl(`/partage/publication/${p.id}`)}
                    isFavorite={favPosts.has(p.id)}
                  />
                  <VideoLink video={videoFor(p.video_id)} className="mt-3" compact />
                </>
              ) : (
                <p className="mt-3 flex-1 text-sm text-muted-foreground">
                  {c.code === "conseil_opulence" ? "Le prochain conseil de Roméo Pacôme Tsanang sera publié après sa validation." : "Bientôt disponible."}
                </p>
              )}
            </section>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Link href="/inspiration/quiz" className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-gold/50">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-gold-soft">
            <Brain className="size-5 text-gold-text" aria-hidden />
          </span>
          <span>
            <span className="block text-sm font-semibold">Quiz du lexique</span>
            <span className="block text-xs text-muted-foreground">Testez vos connaissances en 5 questions sur les termes de la bourse.</span>
          </span>
        </Link>
        <EbookPromo price={ebook?.price_fcfa} context="inspiration" />
      </div>
    </div>
  );
}
