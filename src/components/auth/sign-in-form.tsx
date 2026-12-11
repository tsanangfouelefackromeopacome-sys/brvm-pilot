"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Field, FormAlert } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signInSchema, type SignInInput } from "@/lib/validation/auth";
import { signInAction } from "@/server/actions/auth";
import { PasswordInput } from "./password-input";

export function SignInForm({ next, notice }: { next?: string; notice?: string }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<SignInInput>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await signInAction(values, next);
      if (res && !res.ok) setServerError(res.error);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {notice && <FormAlert kind="success">{notice}</FormAlert>}
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="email" label="Adresse e-mail" error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          className="h-10"
          aria-invalid={Boolean(errors.email)}
          {...form.register("email")}
        />
      </Field>
      <Field id="password" label="Mot de passe" error={errors.password?.message}>
        <PasswordInput id="password" autoComplete="current-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </Field>
      <div className="flex justify-end">
        <Link href="/mot-de-passe-oublie" className="text-sm text-gold-text hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Se connecter
      </Button>
    </form>
  );
}
