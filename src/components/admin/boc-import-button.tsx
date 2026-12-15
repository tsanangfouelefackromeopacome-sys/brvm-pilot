"use client";

import { useTransition } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runBocImportAction } from "@/server/actions/admin/boc";

export function BocImportButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await runBocImportAction();
          if (res.ok) toast.success(res.message ?? "Import terminé.");
          else toast.error(res.error);
        })
      }
    >
      <Download className={pending ? "animate-pulse" : undefined} aria-hidden /> {pending ? "Import en cours (jusqu'à 3 min)…" : "Importer le dernier BOC"}
    </Button>
  );
}
