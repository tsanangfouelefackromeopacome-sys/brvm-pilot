"use client";

import { BadgeCheck, ExternalLink, Globe, Loader2, Mail, MapPin, MessageSquareText, Phone, Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { GridSummary } from "@/components/sgi/grid-summary";
import { brokerShortName } from "@/lib/brokers/match";
import type { OfficialTariff } from "@/lib/finance/sgi-grid";
import { formatDate } from "@/lib/format";
import { actorCoordinates, joinFr, mapLink, phoneLinks, REVIEW_STATUS_LABEL, websiteLabel, type ActorRating } from "@/lib/news/actors";
import { deleteActorReviewAction, loadActorReviewsAction, saveActorReviewAction, type ActorReviewsData } from "@/server/actions/actor-reviews";
import { formatRating, StarInput, Stars } from "./star-rating";

export interface ActorCardData {
  id: string;
  name: string;
  type_label: string;
  country: string | null;
  legal_form: string | null;
  approval_ref: string | null;
  approval_date: string | null;
  head_office: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  website_verified: string | null;
  website_verified_on: string | null;
  website_hidden: boolean;
  email_override: string | null;
  phone_override: string | null;
  head_office_override: string | null;
  /** Dépôt minimum pour ouvrir un compte (SGI) */
  account_minimum?: string | null;
}

const linkClass = "inline-flex items-center gap-1 break-all text-gold-text hover:underline";

/** Carte d'un acteur agréé : un clic ouvre sa fiche complète (coordonnées, agrément, avis des membres). */
export function ActorCard({
  actor,
  rating,
  syncedAt,
  tariff = null,
}: {
  actor: ActorCardData;
  rating: ActorRating | null;
  syncedAt: string | null;
  /** Grille tarifaire publiée (SGI) */
  tariff?: OfficialTariff | null;
}) {
  const [open, setOpen] = useState(false);
  const { site, siteHidden, phone, email } = actorCoordinates(actor);
  return (
    <>
      <div className="flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors has-[button:hover]:border-gold/50">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="flex w-full flex-1 flex-col p-4 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <span className="font-medium text-balance">{actor.name}</span>
          <span className="mt-0.5 text-xs text-muted-foreground">{[actor.country, actor.legal_form].filter(Boolean).join(" · ")}</span>
          <span className="mt-2 flex items-center gap-1.5 text-xs">
            {rating?.reviews ? (
              <>
                <Stars value={rating.average} />
                <span className="font-medium">{formatRating(rating.average)}</span>
                <span className="text-muted-foreground">
                  ({rating.reviews} avis)
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Pas encore d&apos;avis</span>
            )}
          </span>
          <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {actor.approval_ref && (
              <span className="inline-flex items-center gap-1">
                <BadgeCheck className="size-3.5 text-gold-text" aria-hidden /> {actor.approval_ref}
              </span>
            )}
            {phone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" aria-hidden /> Téléphone
              </span>
            )}
            {email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="size-3.5" aria-hidden /> E-mail
              </span>
            )}
          </span>
          <span className="mt-auto pt-3 text-xs font-medium text-gold-text">Voir la fiche et les avis</span>
        </button>
        {site ? (
          <a
            href={site.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="flex items-center gap-1.5 border-t px-4 py-2.5 text-xs text-gold-text transition-colors outline-none hover:bg-muted/40 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <Globe className="size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{websiteLabel(site.url)}</span>
            <ExternalLink className="size-3 shrink-0" aria-hidden />
            <span className="sr-only">(site de {actor.name}, nouvel onglet)</span>
          </a>
        ) : (
          <p className="flex items-center gap-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <Globe className="size-3.5 shrink-0" aria-hidden /> {siteHidden ? "Site internet indisponible pour le moment" : "Site non publié par l'AMF-UMOA"}
          </p>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-lg leading-snug">{actor.name}</DialogTitle>
            <DialogDescription>
              {actor.type_label}
              {actor.country && ` · ${actor.country}`}
            </DialogDescription>
          </DialogHeader>
          {open && <ActorDetails actor={actor} rating={rating} syncedAt={syncedAt} tariff={tariff} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ActorDetails({ actor, rating, syncedAt, tariff }: { actor: ActorCardData; rating: ActorRating | null; syncedAt: string | null; tariff: OfficialTariff | null }) {
  const { site, email, phone, headOffice, corrected } = actorCoordinates(actor);
  const phones = phoneLinks(phone);
  const map = mapLink([actor.name, headOffice, actor.country]);
  return (
    <div className="space-y-5">
      <dl className="grid gap-3 text-sm">
        <Row label="Agrément">
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="border-gold/40 text-gold-text">
              <BadgeCheck aria-hidden /> Agréé par l&apos;AMF-UMOA
            </Badge>
            {actor.approval_ref && <span className="font-medium">{actor.approval_ref}</span>}
            {actor.approval_date && <span className="text-muted-foreground">du {formatDate(actor.approval_date)}</span>}
          </span>
        </Row>
        {actor.legal_form && <Row label="Forme juridique">{actor.legal_form}</Row>}
        {(headOffice || actor.country) && (
          <Row label="Adresse" icon={MapPin}>
            <span>{[headOffice, actor.country].filter(Boolean).join(", ")}</span>
            {map && (
              <a href={map} target="_blank" rel="noopener noreferrer nofollow" className={`${linkClass} mt-1 text-xs`}>
                Voir sur la carte <ExternalLink className="size-3" aria-hidden />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            )}
          </Row>
        )}
        {phones.length > 0 && (
          <Row label="Téléphone" icon={Phone}>
            <span className="flex flex-col gap-0.5">
              {phones.map((p) =>
                p.href ? (
                  <a key={p.label} href={p.href} className={linkClass}>
                    {p.label}
                  </a>
                ) : (
                  <span key={p.label}>{p.label}</span>
                ),
              )}
            </span>
          </Row>
        )}
        {email && (
          <Row label="E-mail" icon={Mail}>
            <a href={`mailto:${email}`} className={linkClass}>
              {email}
            </a>
          </Row>
        )}
        {site && (
          <Row label="Site web" icon={Globe}>
            <a href={site.url} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
              {websiteLabel(site.url)} <ExternalLink className="size-3 shrink-0" aria-hidden />
              <span className="sr-only">(nouvel onglet)</span>
            </a>
            {site.verifiedOn && (
              <span className="mt-1 text-xs text-muted-foreground">
                Vérifié par l&apos;équipe BRVM PILOT le {formatDate(site.verifiedOn)}
                {site.replacesOfficial
                  ? ", à la place de l'adresse publiée par l'AMF-UMOA, qui n'est plus à jour."
                  : actor.website
                    ? "."
                    : ", l'AMF-UMOA ne publiant pas de site pour cet acteur."}
              </span>
            )}
          </Row>
        )}
        {actor.account_minimum && (
          <Row label="Dépôt minimum">
            <span>{actor.account_minimum}</span>
            <span className="mt-1 text-xs text-muted-foreground">Relevé Rich Bourse du 23/12/2026, à confirmer auprès de la SGI.</span>
          </Row>
        )}
      </dl>
      {tariff && <GridSummary actorId={actor.id} shortName={brokerShortName(actor.name)} tariff={tariff} className="rounded-lg border bg-muted/30 p-3" />}
      {!email && !site && !phone && (
        <p className="text-xs text-muted-foreground">La liste officielle ne donne pas encore de coordonnées pour cet acteur.</p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Coordonnées publiées par l&apos;AMF-UMOA{syncedAt && ` (liste lue le ${formatDate(syncedAt)})`}
        {corrected.length > 0 && `, sauf ${joinFr(corrected)}, mis à jour par l'équipe BRVM PILOT`}. Seules les adresses de la société sont
        reprises. Vérifiez-les auprès de l&apos;acteur avant tout versement : BRVM PILOT n&apos;est ni une SGI ni un conseiller agréé.
      </p>
      <Reviews actorId={actor.id} rating={rating} />
    </div>
  );
}

function Row({ label, icon: Icon, children }: { label: string; icon?: typeof Phone; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon className="size-3.5" aria-hidden />}
        {label}
      </dt>
      <dd className="flex min-w-0 flex-col">{children}</dd>
    </div>
  );
}

function Reviews({ actorId, rating }: { actorId: string; rating: ActorRating | null }) {
  const [data, setData] = useState<ActorReviewsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadActorReviewsAction(actorId).then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) setData(res.data);
      else setError(res.ok ? "Les avis ne peuvent pas être chargés." : res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [actorId]);

  return (
    <section aria-labelledby={`avis-${actorId}`} className="space-y-4 border-t pt-4">
      <h3 id={`avis-${actorId}`} className="font-heading text-base font-medium">
        Avis des membres
      </h3>
      <Summary rating={rating} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!data && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Chargement des avis…
        </p>
      )}
      {data && (
        <>
          <ReviewForm key={data.mine ? `${data.mine.rating}-${data.mine.status}` : "nouveau"} actorId={actorId} mine={data.mine} onSaved={(mine) => setData({ ...data, mine })} />
          {data.reviews.length > 0 ? (
            <ul className="space-y-3">
              {data.reviews.map((r, i) => (
                <li key={`${r.updatedAt}-${i}`} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Stars value={r.rating} />
                    <span>Avis d&apos;un membre</span>
                    <span aria-hidden>·</span>
                    <time dateTime={r.updatedAt}>{formatDate(r.updatedAt)}</time>
                  </div>
                  <p className="mt-1.5 text-sm whitespace-pre-line">{r.comment}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <MessageSquareText className="size-4" aria-hidden /> Aucun commentaire publié pour le moment.
            </p>
          )}
        </>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Les avis expriment l&apos;expérience des membres (accueil, ouverture de compte, frais, réactivité). Ils sont anonymes, relus avant
        publication, et ne constituent pas une recommandation.
      </p>
    </section>
  );
}

function Summary({ rating }: { rating: ActorRating | null }) {
  if (!rating?.reviews) return <p className="text-sm text-muted-foreground">Aucune note pour le moment. Soyez le premier à donner votre avis.</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div>
        <p className="font-heading text-3xl font-semibold tabular-nums">{formatRating(rating.average)}</p>
        <Stars value={rating.average} size="size-4" />
        <p className="mt-0.5 text-xs text-muted-foreground">{rating.reviews} avis</p>
      </div>
      <ul className="min-w-40 flex-1 space-y-1" aria-label="Répartition des notes">
        {[5, 4, 3, 2, 1].map((n) => {
          const count = rating.stars[n - 1] ?? 0;
          return (
            <li key={n} className="flex items-center gap-2 text-xs">
              <span className="w-14 shrink-0 text-muted-foreground">
                {n} étoile{n > 1 ? "s" : ""}
              </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span className="block h-full rounded-full bg-gold" style={{ width: `${(count / rating.reviews) * 100}%` }} />
              </span>
              <span className="w-6 text-right tabular-nums">{count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReviewForm({
  actorId,
  mine,
  onSaved,
}: {
  actorId: string;
  mine: ActorReviewsData["mine"];
  onSaved: (mine: ActorReviewsData["mine"]) => void;
}) {
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      setError(null);
      const res = await saveActorReviewAction({ actorId, rating, comment });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Avis enregistré.");
      onSaved({ rating, comment: comment.trim() || null, status: res.data?.status ?? "en_attente" });
    });

  const remove = () =>
    startTransition(async () => {
      const res = await deleteActorReviewAction(actorId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Avis retiré.");
      onSaved(null);
    });

  return (
    <form
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{mine ? "Votre avis" : "Donner mon avis"}</p>
        {mine?.comment && (
          <Badge variant="outline" className={mine.status === "publie" ? "border-positive/40 text-positive" : undefined}>
            Commentaire : {REVIEW_STATUS_LABEL[mine.status] ?? mine.status}
          </Badge>
        )}
      </div>
      <StarInput value={rating} onChange={setRating} disabled={pending} />
      <label className="block space-y-1 text-xs text-muted-foreground">
        Commentaire (facultatif)
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={800}
          rows={3}
          disabled={pending}
          placeholder="Votre expérience : accueil, ouverture de compte, frais, délais…"
          className="text-sm text-foreground"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || rating < 1}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {mine ? "Mettre à jour mon avis" : "Publier ma note"}
        </Button>
        {mine && (
          <Button type="button" variant="outline" disabled={pending} onClick={remove}>
            <Trash2 aria-hidden /> Retirer mon avis
          </Button>
        )}
      </div>
    </form>
  );
}
