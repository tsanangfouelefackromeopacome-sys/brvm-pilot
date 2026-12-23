"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { syncShopSalesAction } from "@/server/actions/admin/payments";

/** Récupère auprès de la boutique Chariow les ventes qu'elle n'a pas notifiées. */
export function ShopSyncButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await syncShopSalesAction();
          if (res.ok) toast.success(res.message ?? "Ventes à jour.", { duration: 12_000 });
          else toast.error(res.error, { duration: 15_000 });
        })
      }
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Lecture des ventes…" : "Récupérer les ventes de la boutique"}
    </Button>
  );
}
