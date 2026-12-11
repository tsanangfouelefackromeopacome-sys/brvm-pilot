"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-negative-soft">
        <TriangleAlert className="size-5 text-negative" />
      </div>
      <h1 className="text-lg font-semibold">Une erreur est survenue</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Nous n&apos;avons pas pu charger cette page. Vérifiez votre connexion puis réessayez.
        {error.digest && <span className="mt-1 block text-xs">Référence : {error.digest}</span>}
      </p>
      <Button className="mt-6" onClick={reset}>
        <RefreshCw /> Réessayer
      </Button>
    </div>
  );
}
