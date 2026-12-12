import { Quote as QuoteIcon } from "lucide-react";
import { VideoLink } from "@/components/inspiration/video-link";
import { QuoteSignature } from "@/components/inspiration/quote-signature";
import { WEEKLY_CALENDAR } from "@/lib/content/constants";
import type { VideoLinkData } from "@/lib/content/videos";
import { SectionHeading } from "./section-heading";

export function InspirationTeaser({
  quote,
  video,
}: {
  quote: { text: string; author_name: string | null; author_verified: boolean; source_label: string } | null;
  video?: VideoLinkData | null;
}) {
  return (
    <section id="inspiration" className="scroll-mt-20 border-t py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <SectionHeading
            align="left"
            eyebrow="BRVM Inspiration"
            title="Une dose de culture financière chaque jour"
            description="Citation du jour, conseil de l'investisseur, « Le saviez-vous ? », lexique et conseils de Roméo Pacôme Tsanang : un rendez-vous quotidien pour progresser pas à pas."
          />
          <ul className="mt-8 grid grid-cols-7 gap-1.5">
            {WEEKLY_CALENDAR.map((d) => (
              <li key={d.day} className="rounded-lg border bg-card px-1 py-3 text-center">
                <p className="text-[11px] font-semibold text-gold-text">{d.short}</p>
                <p className="mt-1 text-[10px] leading-tight text-muted-foreground">{d.theme}</p>
              </li>
            ))}
          </ul>
        </div>
        <figure className="relative rounded-2xl border bg-card p-8 sm:p-10">
          <QuoteIcon className="size-8 text-gold/60" aria-hidden />
          <p className="mt-2 text-xs font-medium tracking-[0.16em] text-muted-foreground uppercase">Citation du jour</p>
          <blockquote className="mt-4 text-xl leading-relaxed font-medium text-balance sm:text-2xl">
            {quote ? `« ${quote.text} »` : "La citation du jour sera bientôt disponible."}
          </blockquote>
          {quote && (
            <figcaption className="mt-6">
              <QuoteSignature quote={quote} />
            </figcaption>
          )}
          <VideoLink video={video} className="mt-6 sm:max-w-md" />
        </figure>
      </div>
    </section>
  );
}
