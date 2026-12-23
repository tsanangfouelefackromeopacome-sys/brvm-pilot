import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { ContactForm } from "@/components/legal/contact-form";
import { getCurrentUser } from "@/lib/auth/session";
import { COMMUNITY_LINKS } from "@/lib/founder";

export const metadata: Metadata = { title: "Contact", description: "Écrire à l'équipe BRVM PILOT.", alternates: { canonical: "/contact" } };

export default async function ContactPage() {
  const current = await getCurrentUser();
  return (
    <LegalPage title="Contact" intro="Une question sur la plateforme, votre compte, un abonnement ou vos données ? Écrivez-nous.">
      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <ContactForm defaultName={current?.profile.full_name ?? undefined} defaultEmail={current?.user.email ?? undefined} />
      </section>

      <LegalSection title="Rejoindre la communauté">
        <ul className="!list-none !pl-0">
          {COMMUNITY_LINKS.map((l) => (
            <li key={l.href} className="!pl-0">
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-gold-text hover:underline">
                {l.label} · {l.handle} <ExternalLink className="size-3" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </LegalSection>

      <LegalSection title="Bon à savoir">
        <p>
          L&apos;équipe ne donne pas de conseil d&apos;investissement personnalisé et ne passe aucun ordre de bourse. Pour investir, adressez-vous à une Société de Gestion
          et d&apos;Intermédiation (SGI) agréée.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
