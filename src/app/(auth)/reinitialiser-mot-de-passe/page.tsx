import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/password-forms";
import { FormAlert } from "@/components/forms/field";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function ResetPasswordPage() {
  const current = await getCurrentUser();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choisir un nouveau mot de passe</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted-foreground">Choisissez un mot de passe robuste que vous n&apos;utilisez nulle part ailleurs.</p>
      {current ? (
        <ResetPasswordForm />
      ) : (
        <div className="space-y-4">
          <FormAlert kind="error">Ce lien est invalide ou a expiré.</FormAlert>
          <Link href="/mot-de-passe-oublie" className="text-sm text-gold-text hover:underline">
            Demander un nouveau lien
          </Link>
        </div>
      )}
    </>
  );
}
