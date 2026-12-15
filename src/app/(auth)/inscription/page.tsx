import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Créer mon compte" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Créer mon compte</h1>
      <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
        Gratuit, sans engagement. Commencez votre parcours d&apos;investisseur averti.
      </p>
      <SignUpForm />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-medium text-gold-text underline underline-offset-2 hover:decoration-2">
          Se connecter
        </Link>
      </p>
    </>
  );
}
