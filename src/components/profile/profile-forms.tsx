"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTheme } from "next-themes";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { NotificationSwitches } from "@/components/forms/notification-switches";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { COUNTRIES, INVESTOR_LEVELS, profileSchema, type NotificationPreferences } from "@/lib/validation/profile";
import { changePasswordAction, deleteAccountAction, updatePreferencesAction, updateProfileAction } from "@/server/actions/profile";
import type { ActionResult } from "@/server/actions/types";

function useServerForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>, onOk?: () => void, onFieldErrors?: (e: Record<string, string[]>) => void) => {
    setServerError(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Enregistré.");
        onOk?.();
      } else {
        setServerError(res.error);
        if (res.fieldErrors) onFieldErrors?.(res.fieldErrors);
      }
    });
  };
  return { serverError, pending, run };
}

type ProfileValues = z.infer<typeof profileSchema>;

export function ProfileForm({ defaults, email }: { defaults: Partial<ProfileValues>; email: string }) {
  const { serverError, pending, run } = useServerForm();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: defaults.fullName ?? "", country: defaults.country, investorLevel: defaults.investorLevel ?? "debutant" },
  });
  const { errors } = form.formState;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit((v) =>
        run(
          () => updateProfileAction(v),
          undefined,
          (fe) => Object.entries(fe).forEach(([k, m]) => form.setError(k as keyof ProfileValues, { message: m[0] })),
        ),
      )}
    >
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="fullName" label="Nom complet" error={errors.fullName?.message}>
          <Input id="fullName" autoComplete="name" className="h-10" {...form.register("fullName")} />
        </Field>
        <Field id="email" label="Adresse e-mail" hint="L'adresse de connexion ne peut pas être modifiée ici.">
          <Input id="email" value={email} readOnly className="h-10 text-muted-foreground" />
        </Field>
        <Field id="country" label="Pays" error={errors.country?.message}>
          <NativeSelect id="country" {...form.register("country")}>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="investorLevel" label="Niveau d'investisseur" error={errors.investorLevel?.message}>
          <NativeSelect id="investorLevel" {...form.register("investorLevel")}>
            {INVESTOR_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer le profil"}
        </Button>
      </div>
    </form>
  );
}

export function PreferencesForm({
  notifications: initialNotifications,
  aiPortfolioAccess: initialAi,
  theme: initialTheme,
}: {
  notifications: NotificationPreferences;
  aiPortfolioAccess: boolean;
  theme: "dark" | "light" | "system";
}) {
  const { serverError, pending, run } = useServerForm();
  const { setTheme } = useTheme();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [aiPortfolioAccess, setAi] = useState(initialAi);
  const [theme, setThemeValue] = useState(initialTheme);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updatePreferencesAction({ notifications, aiPortfolioAccess, theme }), () => setTheme(theme));
      }}
    >
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div>
        <h3 className="mb-2 text-sm font-medium">Notifications</h3>
        <NotificationSwitches value={notifications} onChange={setNotifications} />
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border p-3.5">
        <span className="min-w-0">
          <span className="block text-sm font-medium">Assistant PILOT : accès à mon portefeuille</span>
          <span className="block text-xs text-muted-foreground">Permet à l'assistant de lire un résumé de vos positions. Désactivé par défaut.</span>
        </span>
        <Switch checked={aiPortfolioAccess} onCheckedChange={setAi} />
      </label>
      <Field id="theme" label="Apparence" className="max-w-xs">
        <NativeSelect id="theme" value={theme} onChange={(e) => setThemeValue(e.target.value as typeof theme)}>
          <option value="dark">Sombre</option>
          <option value="light">Clair</option>
          <option value="system">Selon l'appareil</option>
        </NativeSelect>
      </Field>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer les préférences"}
        </Button>
      </div>
    </form>
  );
}

type PasswordValues = z.infer<typeof resetPasswordSchema>;

export function PasswordForm() {
  const { serverError, pending, run } = useServerForm();
  const form = useForm<PasswordValues>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: "", confirmPassword: "" } });
  const { errors } = form.formState;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => run(() => changePasswordAction(v), () => form.reset()))}>
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="password" label="Nouveau mot de passe" error={errors.password?.message} hint="8 caractères minimum, avec lettres et chiffres.">
          <Input id="password" type="password" autoComplete="new-password" className="h-10" {...form.register("password")} />
        </Field>
        <Field id="confirmPassword" label="Confirmer le mot de passe" error={errors.confirmPassword?.message}>
          <Input id="confirmPassword" type="password" autoComplete="new-password" className="h-10" {...form.register("confirmPassword")} />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Modification…" : "Modifier le mot de passe"}
        </Button>
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const { serverError, pending, run } = useServerForm();
  const [confirmation, setConfirmation] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => deleteAccountAction({ confirmation }));
      }}
    >
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <p className="text-sm text-muted-foreground">
        La suppression est définitive : profil, portefeuilles, transactions, dividendes, favoris, progression et conversations seront effacés.
      </p>
      <Field id="confirmation" label="Saisissez SUPPRIMER pour confirmer" className="max-w-xs">
        <Input id="confirmation" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" className="h-10" />
      </Field>
      <Button type="submit" variant="destructive" disabled={pending || confirmation !== "SUPPRIMER"}>
        {pending ? "Suppression…" : "Supprimer définitivement mon compte"}
      </Button>
    </form>
  );
}
