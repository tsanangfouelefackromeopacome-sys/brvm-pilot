"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Link2, Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { actorCorrectionSchema, type ActorCorrectionInput, type ActorCorrectionValues } from "@/lib/validation/actor-admin";
import { runActorLinksCheckAction, updateActorCorrectionAction } from "@/server/actions/admin/actors";

export interface ActorCorrectionData {
  id: string;
  name: string;
  website: string | null;
  email: string | null;
  phone: string | null;
  head_office: string | null;
  website_verified: string | null;
  website_hidden: boolean;
  email_override: string | null;
  phone_override: string | null;
  head_office_override: string | null;
}

const official = (v: string | null) => `AMF-UMOA : ${v ?? "non publié"}. Laissez vide pour afficher la valeur officielle.`;

function CorrectionForm({ actor, onDone }: { actor: ActorCorrectionData; onDone: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<ActorCorrectionInput, unknown, ActorCorrectionValues>({
    resolver: zodResolver(actorCorrectionSchema),
    defaultValues: {
      website: actor.website_verified ?? "",
      websiteHidden: actor.website_hidden,
      email: actor.email_override ?? "",
      phone: actor.phone_override ?? "",
      headOffice: actor.head_office_override ?? "",
    },
  });
  const { errors } = form.formState;
  const website = useWatch({ control: form.control, name: "website" });

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await updateActorCorrectionAction(actor.id, {
        website: values.website ?? "",
        websiteHidden: values.websiteHidden,
        email: values.email ?? "",
        phone: values.phone ?? "",
        headOffice: values.headOffice ?? "",
      });
      if (res.ok) {
        toast.success(res.message ?? "Fiche mise à jour.");
        onDone();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof ActorCorrectionInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="website" label="Site internet" optional error={errors.website?.message} hint={official(actor.website)}>
        <Input id="website" inputMode="url" className="h-10" placeholder="https://www.societe.com" {...form.register("website")} />
      </Field>
      {actor.website && !website?.trim() && (
        <CheckboxField
          id="websiteHidden"
          label="Ne pas afficher le site publié par l'AMF-UMOA"
          hint="Pour une adresse périmée ou en panne, quand aucun site corrigé n'est connu."
          {...form.register("websiteHidden")}
        />
      )}
      <Field id="email" label="E-mail" optional error={errors.email?.message} hint={official(actor.email)}>
        <Input id="email" type="email" className="h-10" placeholder="contact@societe.com" {...form.register("email")} />
      </Field>
      <Field id="phone" label="Téléphone" optional error={errors.phone?.message} hint={official(actor.phone)}>
        <Input id="phone" type="tel" className="h-10" placeholder="+225 27 20 00 00 00" {...form.register("phone")} />
      </Field>
      <Field id="headOffice" label="Adresse du siège" optional error={errors.headOffice?.message} hint={official(actor.head_office)}>
        <Input id="headOffice" className="h-10" {...form.register("headOffice")} />
      </Field>
      <p className="text-xs text-muted-foreground">
        Vérifiez chaque information auprès de la société avant de l&apos;enregistrer. Le nom, le type et l&apos;agrément restent ceux publiés
        par l&apos;AMF-UMOA. La lecture quotidienne de l&apos;AMF-UMOA ne remplace jamais vos corrections.
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}

/** Ouvre le formulaire de correction des coordonnées d'un acteur. */
export function ActorCorrectionButton({ actor }: { actor: ActorCorrectionData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden /> Modifier
        <span className="sr-only"> les coordonnées de {actor.name}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="pr-8">
            <DialogTitle className="leading-snug">{actor.name}</DialogTitle>
            <DialogDescription>Corriger les coordonnées affichées aux membres.</DialogDescription>
          </DialogHeader>
          {open && <CorrectionForm actor={actor} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Contrôle immédiat des liens de tous les sites (environ 30 s). */
export function ActorLinksCheckButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await runActorLinksCheckAction();
          if (res.ok) toast.success(res.message ?? "Contrôle terminé.");
          else toast.error(res.error);
        })
      }
    >
      <Link2 className={pending ? "animate-pulse" : undefined} aria-hidden /> {pending ? "Contrôle en cours (30 s environ)…" : "Vérifier les liens maintenant"}
    </Button>
  );
}
