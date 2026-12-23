import type { Metadata } from "next";
import { BadgeCheck, BookOpenCheck, CheckCircle2, FileText, GraduationCap, Lock, Users } from "lucide-react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Disclaimer } from "@/components/common/disclaimer";
import { TrackedExternalLink } from "@/components/common/tracked-link";
import { FOUNDER } from "@/lib/founder";
import { formatFCFA } from "@/lib/format";
import { COACHING_SLUG, EBOOK_SLUG, getProduct, parseAuthorizedTestimonials, parseFaq } from "@/server/queries/commerce";

export const metadata: Metadata = {
  alternates: { canonical: "/ebook" },
  title: "La BRVM pour les Nuls — l'ebook",
  description: "Le guide simple et pratique pour comprendre la BRVM, éviter les erreurs des débutants et préparer son premier investissement.",
};

function BuyButton({ url, id, label = "Obtenir l'ebook", className }: { url: string | null; id: string; label?: string; className?: string }) {
  if (!url) return <p className="text-sm text-muted-foreground">La vente en ligne n'est pas encore ouverte.</p>;
  return (
    <TrackedExternalLink href={url} eventType="clic_ebook" entityId={id} className={className ?? "h-12 px-6 text-base"}>
      {label}
    </TrackedExternalLink>
  );
}

export default async function EbookPage() {
  const [ebook, coaching] = await Promise.all([getProduct(EBOOK_SLUG), getProduct(COACHING_SLUG)]);
  if (!ebook) notFound();
  const faq = parseFaq(ebook.faq);
  const testimonials = parseAuthorizedTestimonials(ebook.testimonials);
  const discount = ebook.compare_at_price_fcfa && ebook.compare_at_price_fcfa > ebook.price_fcfa ? Math.round((1 - ebook.price_fcfa / ebook.compare_at_price_fcfa) * 100) : null;

  return (
    <div className="pb-24 lg:pb-0">
      {/* Héro */}
      <section className="relative overflow-hidden border-b">
        <div className="hero-glow absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:px-8">
          <div className="order-2 lg:order-1">
            <p className="text-xs font-semibold tracking-[0.18em] text-gold-text uppercase">Ebook · Guide pratique</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{ebook.title}</h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">{ebook.subtitle}</p>
            <ul className="mt-6 space-y-2.5">
              {ebook.benefits.map((b) => (
                <li key={b} className="flex gap-2.5 text-[15px]">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gold-text" aria-hidden /> {b}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-end gap-x-4 gap-y-2">
              <p className="tabular text-4xl font-semibold text-gold-text">{formatFCFA(ebook.price_fcfa)}</p>
              {discount && (
                <>
                  <p className="tabular pb-1 text-lg text-muted-foreground line-through">{formatFCFA(ebook.compare_at_price_fcfa)}</p>
                  <span className="mb-1.5 rounded-full bg-positive-soft px-2.5 py-0.5 text-xs font-semibold text-positive">−{discount} %</span>
                </>
              )}
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <BuyButton url={ebook.purchase_url} id={ebook.id} />
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3.5" aria-hidden /> Paiement sur la boutique sécurisée de notre partenaire. BRVM PILOT ne collecte aucune donnée bancaire.
              </p>
            </div>
          </div>
          <div className="relative order-1 mx-auto w-full max-w-md lg:order-2">
            <div className="absolute -inset-10 rounded-full bg-gold/10 blur-3xl" aria-hidden />
            <Image
              src="/images/ebook-mockup.jpg"
              alt="L'ebook « La BRVM pour les Nuls » présenté sur un livre et une tablette"
              width={1200}
              height={1200}
              priority
              className="relative rounded-2xl border shadow-2xl"
              sizes="(max-width: 1024px) 90vw, 448px"
            />
          </div>
        </div>
      </section>

      {/* Pour qui / Contenu */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-2 lg:px-8">
        <div className="rounded-2xl border bg-card p-6 sm:p-8">
          <Users className="size-6 text-gold-text" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">Pour qui ?</h2>
          <ul className="mt-4 space-y-3">
            {ebook.audience.map((a) => (
              <li key={a} className="flex gap-2.5 text-sm text-muted-foreground">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden /> {a}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border bg-card p-6 sm:p-8">
          <BookOpenCheck className="size-6 text-gold-text" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">Ce que vous recevez</h2>
          <ul className="mt-4 space-y-3">
            {ebook.contents.map((c) => (
              <li key={c} className="flex gap-2.5 text-sm text-muted-foreground">
                <FileText className="mt-0.5 size-4 shrink-0 text-gold-text" aria-hidden /> {c}
              </li>
            ))}
          </ul>
          {ebook.file_info && <p className="mt-4 text-xs text-muted-foreground">Format : {ebook.file_info}, livrés par la boutique après paiement.</p>}
        </div>
      </section>

      <section className="border-y bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pourquoi ce guide ?</h2>
          <p className="mt-4 text-muted-foreground">{ebook.description}</p>
          <p className="mt-4 text-sm text-muted-foreground">
            Rédigé par <strong className="text-foreground">{FOUNDER.fullName}</strong>, investisseur à la BRVM et formateur, dans un langage simple et adapté aux réalités de l&apos;UEMOA et du Cameroun.
          </p>
          <div className="mt-8 flex justify-center">
            <BuyButton url={ebook.purchase_url} id={ebook.id} label={`Obtenir l'ebook · ${formatFCFA(ebook.price_fcfa)}`} />
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-semibold">Ils ont lu le guide</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {testimonials.map((t, i) => (
              <figure key={i} className="rounded-xl border bg-card p-5">
                <blockquote className="text-sm">« {t.texte} »</blockquote>
                <figcaption className="mt-3 text-xs text-muted-foreground">— {t.nom}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {coaching && (
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 rounded-2xl border border-gold/30 bg-gradient-to-br from-gold-soft to-transparent p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-gold-text uppercase">
                <GraduationCap className="size-4" aria-hidden /> Accompagnement · {coaching.file_info || "Places limitées"}
              </p>
              <h2 className="mt-2 text-xl font-semibold sm:text-2xl">{coaching.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{coaching.description}</p>
            </div>
            <div className="shrink-0 md:text-right">
              <p className="tabular text-2xl font-semibold">{formatFCFA(coaching.price_fcfa)}</p>
              {coaching.purchase_url && (
                <TrackedExternalLink href={coaching.purchase_url} eventType="clic_accompagnement" entityId={coaching.id} variant="outline" className="mt-3">
                  Découvrir l&apos;accompagnement
                </TrackedExternalLink>
              )}
            </div>
          </div>
        </section>
      )}

      {faq.length > 0 && (
        <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-2xl font-semibold">Questions fréquentes</h2>
          <div className="mt-8 space-y-2">
            {faq.map((f) => (
              <details key={f.q} className="group rounded-xl border bg-card p-4">
                <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">{f.q}</summary>
                <p className="mt-2 text-sm text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <Disclaimer />
      </div>

      {/* Barre d'achat mobile */}
      {ebook.purchase_url && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">La BRVM pour les Nuls</p>
              <p className="tabular font-semibold text-gold-text">{formatFCFA(ebook.price_fcfa)}</p>
            </div>
            <BuyButton url={ebook.purchase_url} id={ebook.id} label="Obtenir" className="h-11 px-5" />
          </div>
        </div>
      )}
    </div>
  );
}
