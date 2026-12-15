"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { signUpSchema } from "@/lib/validation/auth";
import { signUpAction } from "@/server/actions/auth";
import { PasswordInput } from "./password-input";

type Values = z.input<typeof signUpSchema>;

export function SignUpForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "", acceptTerms: false as unknown as true },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await signUpAction(values);
      if (res.ok) setSuccess(res.message ?? "Compte créé.");
      else setServerError(res.error);
    });
  });

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-positive-soft">
          <MailCheck className="size-5 text-positive" />
        </div>
        <h2 className="text-lg font-semibold">Compte créé</h2>
        <p className="text-sm text-muted-foreground">{success}</p>
        <Link href="/connexion" className="inline-block text-sm text-gold-text hover:underline">
          Aller à la page de connexion
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="fullName" label="Nom complet" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" className="h-10" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
      </Field>
      <Field id="email" label="Adresse e-mail" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" className="h-10" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
      </Field>
      <Field id="password" label="Mot de passe" error={errors.password?.message} hint="8 caractères minimum, avec des lettres et des chiffres.">
        <PasswordInput id="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </Field>
      <Field id="confirmPassword" label="Confirmer le mot de passe" error={errors.confirmPassword?.message}>
        <PasswordInput id="confirmPassword" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
      </Field>
      <div className="space-y-1.5">
        <div className="flex items-start gap-2.5">
          <Controller
            control={form.control}
            name="acceptTerms"
            render={({ field }) => (
              <Checkbox
                id="acceptTerms"
                checked={Boolean(field.value)}
                onCheckedChange={(v) => field.onChange(v === true)}
                aria-invalid={Boolean(errors.acceptTerms)}
                className="mt-0.5"
              />
            )}
          />
          <label htmlFor="acceptTerms" className="text-sm leading-snug text-muted-foreground">
            J&apos;accepte les{" "}
            <Link href="/conditions" className="text-gold-text underline underline-offset-2 hover:decoration-2" target="_blank">
              conditions d&apos;utilisation
            </Link>{" "}
            et la{" "}
            <Link href="/confidentialite" className="text-gold-text underline underline-offset-2 hover:decoration-2" target="_blank">
              politique de confidentialité
            </Link>
            . Je comprends que BRVM PILOT est une plateforme éducative.
          </label>
        </div>
        {errors.acceptTerms && (
          <p role="alert" className="text-xs text-negative">
            {errors.acceptTerms.message}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Créer mon compte
      </Button>
    </form>
  );
}
