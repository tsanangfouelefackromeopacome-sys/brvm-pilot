import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookOpen, LineChart, Wallet } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Disclaimer } from "@/components/common/disclaimer";
import { OnboardingForm } from "@/components/onboarding/onboarding-form";
import { requireUser } from "@/lib/auth/session";
import { parseNotificationPreferences } from "@/lib/validation/profile";

export const metadata: Metadata = { title: "Bienvenue" };

const STEPS = [
  { icon: LineChart, title: "Suivez la BRVM", text: "Cours, indices et fiches des sociétés cotées." },
  { icon: Wallet, title: "Pilotez votre portefeuille", text: "Prix moyen, plus-values et dividendes calculés pour vous." },
  { icon: BookOpen, title: "Apprenez chaque jour", text: "Académie, lexique, inspiration et assistant pédagogique." },
];

export default async function WelcomePage() {
  const { profile } = await requireUser();
  if (profile.onboarding_completed) redirect("/tableau-de-bord");

  return (
    <div className="min-h-dvh px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Logo />
        <h1 className="mt-10 text-3xl font-semibold tracking-tight">Bienvenue sur BRVM PILOT</h1>
        <p className="mt-2 text-muted-foreground">Trois questions rapides pour personnaliser votre espace.</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.title} className="rounded-xl border bg-card p-4">
              <s.icon className="size-5 text-gold-text" aria-hidden />
              <p className="mt-2 text-sm font-semibold">{s.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-8 rounded-2xl border bg-card p-5 sm:p-8">
          <OnboardingForm
            defaultName={profile.full_name}
            defaultCountry={profile.country}
            defaultNotifications={parseNotificationPreferences(profile.notification_preferences)}
          />
        </div>
        <Disclaimer className="mt-6" />
      </div>
    </div>
  );
}
