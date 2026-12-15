"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { forgotPasswordAction, resetPasswordAction } from "@/server/actions/auth";
import { PasswordInput } from "./password-input";

export function ForgotPasswordForm() {
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<z.input<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const res = await forgotPasswordAction(values);
      setMessage(res.ok ? { kind: "success", text: res.message ?? "" } : { kind: "error", text: res.error });
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {message && <FormAlert kind={message.kind}>{message.text}</FormAlert>}
      <Field id="email" label="Adresse e-mail" error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" className="h-10" {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Recevoir le lien de réinitialisation
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/connexion" className="text-gold-text underline underline-offset-2 hover:decoration-2">
          Retour à la connexion
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<z.input<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const res = await resetPasswordAction(values);
      if (res.ok) {
        setMessage({ kind: "success", text: `${res.message} Redirection vers votre tableau de bord…` });
        setTimeout(() => router.push("/tableau-de-bord"), 1500);
      } else {
        setMessage({ kind: "error", text: res.error });
      }
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {message && <FormAlert kind={message.kind}>{message.text}</FormAlert>}
      <Field id="password" label="Nouveau mot de passe" error={errors.password?.message} hint="8 caractères minimum, avec des lettres et des chiffres.">
        <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field id="confirmPassword" label="Confirmer le mot de passe" error={errors.confirmPassword?.message}>
        <PasswordInput id="confirmPassword" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Enregistrer le nouveau mot de passe
      </Button>
    </form>
  );
}
