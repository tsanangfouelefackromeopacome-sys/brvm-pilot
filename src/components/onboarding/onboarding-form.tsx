"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { NotificationSwitches } from "@/components/forms/notification-switches";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { COUNTRIES, INVESTOR_LEVELS, onboardingSchema, type NotificationPreferences } from "@/lib/validation/profile";
import { completeOnboardingAction } from "@/server/actions/profile";

type Values = z.input<typeof onboardingSchema>;

export function OnboardingForm({
  defaultName,
  defaultCountry,
  defaultNotifications,
}: {
  defaultName: string;
  defaultCountry: string;
  defaultNotifications: NotificationPreferences;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      fullName: defaultName,
      country: (COUNTRIES as readonly string[]).includes(defaultCountry) ? (defaultCountry as Values["country"]) : ("" as Values["country"]),
      investorLevel: "debutant",
      notifications: defaultNotifications,
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const res = await completeOnboardingAction(values);
      if (res && !res.ok) setServerError(res.error);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}

      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm font-semibold"><span className="text-gold-text">1.</span> Faisons connaissance</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="fullName" label="Votre nom" error={errors.fullName?.message}>
            <Input id="fullName" autoComplete="name" className="h-10" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
          </Field>
          <Field id="country" label="Pays de résidence" error={errors.country?.message}>
            <NativeSelect id="country" aria-invalid={Boolean(errors.country)} {...form.register("country")}>
              <option value="" disabled>
                Choisir…
              </option>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold"><span className="text-gold-text">2.</span> Votre expérience en bourse</legend>
        <Controller
          control={form.control}
          name="investorLevel"
          render={({ field }) => (
            <div role="radiogroup" aria-label="Niveau d'investisseur" className="grid gap-3 sm:grid-cols-3">
              {INVESTOR_LEVELS.map((l) => {
                const selected = field.value === l.value;
                return (
                  <button
                    key={l.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => field.onChange(l.value)}
                    className={cn(
                      "rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      selected ? "border-gold bg-gold-soft" : "hover:bg-muted/50",
                    )}
                  >
                    <span className="block text-sm font-semibold">{l.label}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{l.description}</span>
                  </button>
                );
              })}
            </div>
          )}
        />
        <p className="mt-2 text-xs text-muted-foreground">Nous adaptons les parcours de l'Académie et les explications de l'assistant à votre niveau.</p>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold"><span className="text-gold-text">3.</span> Vos notifications</legend>
        <Controller
          control={form.control}
          name="notifications"
          render={({ field }) => <NotificationSwitches value={field.value} onChange={field.onChange} />}
        />
        <p className="mt-2 text-xs text-muted-foreground">Modifiable à tout moment dans Profil et paramètres.</p>
      </fieldset>

      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Accéder à mon tableau de bord
      </Button>
    </form>
  );
}
