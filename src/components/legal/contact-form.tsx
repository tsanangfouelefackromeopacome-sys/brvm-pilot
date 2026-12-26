"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONTACT_SUBJECTS, contactSchema, MAILBOXES, type ContactInput, type ContactValues } from "@/lib/validation/contact";
import { sendContactMessageAction } from "@/server/actions/contact";

export function ContactForm({ defaultName, defaultEmail }: { defaultName?: string; defaultEmail?: string }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<ContactInput, unknown, ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: defaultName ?? "", email: defaultEmail ?? "", subject: "question", message: "", website: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await sendContactMessageAction(values);
      if (res.ok) {
        setSent(true);
        form.reset({ ...values, message: "" });
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof ContactInput, { message: m[0] });
      }
    });
  });

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-xl border border-positive/40 bg-card p-5">
        <p className="flex items-center gap-2 font-medium">
          <CheckCircle2 className="size-5 text-positive" aria-hidden /> Message envoyé
        </p>
        <p className="text-sm text-muted-foreground">Nous vous répondrons à l&apos;adresse indiquée.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setSent(false)}>
          Écrire un autre message
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Nom" error={errors.name?.message}>
          <Input id="name" autoComplete="name" className="h-10" {...form.register("name")} />
        </Field>
        <Field id="email" label="Adresse e-mail" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" className="h-10" {...form.register("email")} />
        </Field>
      </div>
      <Field id="subject" label="Objet" error={errors.subject?.message}>
        <NativeSelect id="subject" {...form.register("subject")}>
          {(["support", "contact"] as const).map((box) => (
            <optgroup key={box} label={MAILBOXES[box].label}>
              {CONTACT_SUBJECTS.filter((s) => s.mailbox === box).map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </Field>
      <Field id="message" label="Message" error={errors.message?.message} hint="Ne communiquez jamais de mot de passe ni de numéro de carte bancaire.">
        <Textarea id="message" rows={6} {...form.register("message")} />
      </Field>
      {/* Champ piège : invisible pour les personnes, ignoré par les lecteurs d'écran */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Site web</label>
        <input id="website" tabIndex={-1} autoComplete="off" {...form.register("website")} />
      </div>
      <p className="text-xs text-muted-foreground">
        Vos coordonnées servent uniquement à répondre à votre message (voir la politique de confidentialité).
      </p>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Envoi…" : "Envoyer le message"}
      </Button>
    </form>
  );
}
