"use client";

import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { setNotificationPreferenceAction } from "@/server/actions/profile";

export function PreferenceSwitch({ prefKey, checked, label, description }: { prefKey: string; checked: boolean; label: string; description?: string }) {
  const [, startTransition] = useTransition();
  const [value, setValue] = useOptimistic(checked);
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </span>
      <Switch
        checked={value}
        onCheckedChange={(next) =>
          startTransition(async () => {
            setValue(next);
            const res = await setNotificationPreferenceAction(prefKey, next);
            if (res.ok) toast.success(res.message);
            else toast.error(res.error);
          })
        }
      />
    </label>
  );
}
