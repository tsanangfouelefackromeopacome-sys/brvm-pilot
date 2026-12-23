"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runDividendsSyncAction } from "@/server/actions/admin/official-news";

/** Lecture immédiate de la page « Paiement de dividendes » de brvm.org et de quelques avis (≈ 30 à 50 s). */
export function DividendsSyncButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await runDividendsSyncAction();
          if (res.ok) toast.success(res.message ?? "Lecture terminée.", { duration: 12_000 });
          else toast.error(res.error, { duration: 12_000 });
        })
      }
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Lecture en cours (50 s environ)…" : "Lire les dividendes maintenant"}
    </Button>
  );
}
