"use client";

import { KeyRound } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { checkShopKeyAction } from "@/server/actions/admin/payments";

/** Vérifie auprès de la boutique Chariow que la clé API est acceptée. */
export function ShopKeyButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await checkShopKeyAction();
          if (res.ok) toast.success(res.message ?? "Clé valide.");
          else toast.error(res.error);
        })
      }
    >
      <KeyRound className={pending ? "animate-pulse" : undefined} aria-hidden /> {pending ? "Vérification…" : "Tester la clé API"}
    </Button>
  );
}
