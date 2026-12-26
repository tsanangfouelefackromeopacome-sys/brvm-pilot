import type { Metadata } from "next";
import { ExternalLink, Headset, Mail } from "lucide-react";
import { LegalPage, LegalSection } from "@/components/legal/legal-page";
import { ContactForm } from "@/components/legal/contact-form";
import { getCurrentUser } from "@/lib/auth/session";
import { mailboxSettings } from "@/lib/email";
import { COMMUNITY_LINKS } from "@/lib/founder";
import { MAILBOXES } from "@/lib/validation/contact";

export const metadata: Metadata = { title: "Contact", description: "Écrire à l'équipe BRVM PILOT.", alternates: { canonical: "/contact" } };

export default async function ContactPage() {
  const current = await getCurrentUser();
  const boxes = mailboxSettings();
  const addresses = [
    { box: "support" as const, address: boxes.support.address, icon: Headset },
    { box: "contact" as const, address: boxes.contact.address, icon: Mail },
  ].filter((a): a is typeof a & { address: string } => Boolean(a.address));
  return (
    <LegalPage
      title="Contact"
      intro="Choisissez l'objet de votre message : il arrive directement au bon service (assistance ou communication générale)."
    >
      <section className="rounded-xl border bg-card p-4 sm:p-6">
        <ContactForm defaultName={current?.profile.full_name ?? undefined} defaultEmail={current?.user.email ?? undefined} />
      </section>

      {addresses.length > 0 && (
        <LegalSection title="Nos adresses">
          <p>Vous pouvez aussi nous écrire directement :</p>
          <div className="not-prose grid gap-3 sm:grid-cols-2">
            {addresses.map(({ box, address, icon: Icon }) => (
              <div key={box} className="rounded-xl border bg-card p-4">
                <p className="flex items-center gap-2 font-medium">
                  <Icon className="size-4 text-gold-text" aria-hidden />
                  <a href={`mailto:${address}`} className="text-gold-text break-all hover:underline">
                    {address}
                  </a>
                </p>
                <p className="mt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{MAILBOXES[box].label}</p>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  {MAILBOXES[box].topics.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </LegalSection>
      )}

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
