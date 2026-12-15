import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/password-forms";
import { buttonVariants } from "@/components/ui/button";
import { authEmailsEnabled } from "@/lib/auth/emails";
import { COMMUNITY_LINKS } from "@/lib/founder";

export const metadata: Metadata = { title: "Mot de passe oublié" };

const WHATSAPP_GROUP = COMMUNITY_LINKS.find((l) => l.label === "Groupe WhatsApp");

export default function ForgotPasswordPage() {
  if (!authEmailsEnabled()) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Mot de passe oublié</h1>
        <div className="mt-4 space-y-3 text-sm text-muted-foreground">
          <p>
            Pendant la phase de test, BRVM PILOT n&apos;envoie pas d&apos;e-mails : la réinitialisation par lien
            n&apos;est donc pas disponible.
          </p>
          <p>
            Écrivez-nous en indiquant l&apos;adresse e-mail de votre compte. Un administrateur vous donnera un{" "}
            <strong className="text-foreground">mot de passe temporaire</strong> ; vous pourrez le changer ensuite dans{" "}
            <strong className="text-foreground">Profil → Sécurité</strong>.
          </p>
          <p>Nous ne vous demanderons jamais votre mot de passe actuel.</p>
        </div>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link href="/contact" className={buttonVariants({ variant: "default" })}>
            Écrire depuis la page Contact
          </Link>
          {WHATSAPP_GROUP && (
            <a
              href={WHATSAPP_GROUP.href}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline" })}
            >
              Groupe WhatsApp
            </a>
          )}
        </div>
        <p className="mt-8 text-center text-sm text-muted-foreground">
          <Link href="/connexion" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
            Retour à la connexion
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Mot de passe oublié</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
        Saisissez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.
      </p>
      <ForgotPasswordForm />
    </>
  );
}
