import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/auth/sign-in-form";
import { FormAlert } from "@/components/forms/field";
import { safeRedirectPath } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Connexion" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeRedirectPath(sp.suivant);
  const notice = sp.deconnecte ? "Vous êtes déconnecté. À bientôt !" : undefined;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Bon retour parmi nous</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted-foreground">Connectez-vous pour retrouver votre tableau de bord.</p>
      {sp.erreur === "lien-invalide" && (
        <div className="mb-4">
          <FormAlert kind="error">Ce lien est invalide ou a expiré. Demandez un nouveau lien si nécessaire.</FormAlert>
        </div>
      )}
      <SignInForm next={next} notice={notice} />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
          Créer mon compte
        </Link>
      </p>
    </>
  );
}
