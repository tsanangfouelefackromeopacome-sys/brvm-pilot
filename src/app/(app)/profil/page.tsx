import type { Metadata } from "next";
import { SectionCard } from "@/components/common/section-card";
import { PushToggle } from "@/components/notifications/push-toggle";
import { DeleteAccountForm, PasswordForm, PreferencesForm, ProfileForm } from "@/components/profile/profile-forms";
import { requireUser } from "@/lib/auth/session";
import { COUNTRIES, parseNotificationPreferences } from "@/lib/validation/profile";

export const metadata: Metadata = { title: "Profil et paramètres" };

export default async function ProfilPage() {
  const { profile } = await requireUser();
  const country = COUNTRIES.find((c) => c === profile.country);
  const level = (["debutant", "intermediaire", "avance"] as const).find((l) => l === profile.investor_level);
  const theme = (["dark", "light", "system"] as const).find((t) => t === profile.theme) ?? "dark";

  return (
    <div className="space-y-6">
      <SectionCard title="Informations personnelles">
        <ProfileForm email={profile.email} defaults={{ fullName: profile.full_name ?? "", country, investorLevel: level }} />
      </SectionCard>
      <SectionCard title="Préférences" description="Notifications, assistant et apparence.">
        <div className="space-y-4">
          <PushToggle />
          <PreferencesForm notifications={parseNotificationPreferences(profile.notification_preferences)} aiPortfolioAccess={profile.ai_portfolio_access} theme={theme} />
        </div>
      </SectionCard>
      <SectionCard title="Sécurité">
        <PasswordForm />
      </SectionCard>
      <SectionCard title="Données personnelles" description="Vos données ne sont ni vendues ni partagées. Chaque utilisateur n'accède qu'à ses propres données.">
        <p className="text-sm text-muted-foreground">
          Vous pouvez exporter vos transactions à tout moment depuis la page Portefeuille (export CSV). Pour toute demande relative à vos données, consultez la{" "}
          <a href="/confidentialite" className="text-gold-text underline underline-offset-4">
            politique de confidentialité
          </a>
          .
        </p>
      </SectionCard>
      <SectionCard title="Supprimer mon compte" className="border-negative/30">
        <DeleteAccountForm />
      </SectionCard>
    </div>
  );
}
