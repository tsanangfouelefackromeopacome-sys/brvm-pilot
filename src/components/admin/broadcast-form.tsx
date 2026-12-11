"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BROADCAST_AUDIENCES, broadcastSchema, type BroadcastInput, type BroadcastValues } from "@/lib/validation/admin";
import { broadcastNotificationAction } from "@/server/actions/admin/users";

const EMPTY: BroadcastInput = { kind: "systeme", audience: "tous", title: "", body: "", link: "", confirm: false as unknown as true };

export function BroadcastForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<BroadcastInput, unknown, BroadcastValues>({ resolver: zodResolver(broadcastSchema), defaultValues: EMPTY });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await broadcastNotificationAction(values);
      if (res.ok) {
        toast.success(res.message ?? "Notification envoyée.");
        form.reset(EMPTY);
      } else {
        setServerError(res.error);
        if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as keyof BroadcastInput, { message: m[0] });
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="audience" label="Destinataires" error={errors.audience?.message}>
          <NativeSelect id="audience" {...form.register("audience")}>
            {BROADCAST_AUDIENCES.map((a) => (
              <option key={a.code} value={a.code}>
                {a.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="kind" label="Type" error={errors.kind?.message}>
          <NativeSelect id="kind" {...form.register("kind")}>
            <option value="systeme">Information</option>
            <option value="actualite">Actualité</option>
            <option value="academie">Académie</option>
          </NativeSelect>
        </Field>
        <Field id="title" label="Titre" error={errors.title?.message} className="sm:col-span-2">
          <Input id="title" className="h-10" {...form.register("title")} />
        </Field>
        <Field id="body" label="Message" optional error={errors.body?.message} className="sm:col-span-2">
          <Textarea id="body" rows={3} {...form.register("body")} />
        </Field>
        <Field id="link" label="Lien dans l'application" optional error={errors.link?.message} hint="Chemin interne, ex. : /academie ou /actualites.">
          <Input id="link" className="h-10" placeholder="/academie" {...form.register("link")} />
        </Field>
      </div>
      <div>
        <Checkbox id="confirm" label="Je confirme l'envoi à tous les destinataires sélectionnés" {...form.register("confirm")} />
        {errors.confirm && <p className="mt-1 text-xs text-negative">{errors.confirm.message}</p>}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Envoi…" : "Envoyer la notification"}
      </Button>
    </form>
  );
}
