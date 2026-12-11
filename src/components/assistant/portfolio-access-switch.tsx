"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setAiPortfolioAccessAction } from "@/server/actions/assistant";

export function PortfolioAccessSwitch({ enabled }: { enabled: boolean }) {
  const [, startTransition] = useTransition();
  const [value, setValue] = useOptimistic(enabled);
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium">Accès à mon portefeuille</span>
        <span className="block text-xs text-muted-foreground">
          Si activé, PILOT reçoit un résumé de vos positions pour personnaliser ses explications. Désactivé par défaut.
        </span>
      </span>
      <Switch
        checked={value}
        onCheckedChange={(next) =>
          startTransition(async () => {
            setValue(next);
            const res = await setAiPortfolioAccessAction(next);
            if (res.ok) toast.success(res.message);
            else toast.error(res.error);
          })
        }
      />
    </label>
  );
}
