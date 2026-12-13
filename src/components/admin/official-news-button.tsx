"use client";

import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runOfficialNewsAction } from "@/server/actions/admin/official-news";

/** Collecte immédiate des publications de brvm.org et de l'AMF-UMOA (≈ 15 à 30 s). */
export function OfficialNewsButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await runOfficialNewsAction();
          if (res.ok) toast.success(res.message ?? "Collecte terminée.");
          else toast.error(res.error);
        })
      }
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Collecte en cours (30 s environ)…" : "Collecter maintenant"}
    </Button>
  );
}
