import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Compte suspendu" };

export default function SuspendedPage() {
  return (
    <div className="text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-negative-soft">
        <ShieldAlert className="size-5 text-negative" />
      </div>
      <h1 className="text-xl font-semibold">Compte suspendu</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        L&apos;accès à votre compte a été suspendu par l&apos;équipe BRVM PILOT. Si vous pensez qu&apos;il s&apos;agit d&apos;une
        erreur, <Link href="/contact" className="text-gold-text underline underline-offset-2 hover:decoration-2">contactez-nous</Link>.
      </p>
      <form action={signOutAction} className="mt-6">
        <Button type="submit" variant="outline">Se déconnecter</Button>
      </form>
    </div>
  );
}
