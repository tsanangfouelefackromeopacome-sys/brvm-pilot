"use client";

import { Switch } from "@/components/ui/switch";
import { NOTIFICATION_KEYS, type NotificationPreferences } from "@/lib/validation/profile";

export function NotificationSwitches({
  value,
  onChange,
}: {
  value: NotificationPreferences;
  onChange: (next: NotificationPreferences) => void;
}) {
  return (
    <ul className="divide-y rounded-xl border">
      {NOTIFICATION_KEYS.map((n) => {
        return (
          <li key={n.key}>
            <label className="flex cursor-pointer items-center justify-between gap-4 p-3.5" data-testid={`notif-${n.key}`}>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{n.label}</span>
                <span className="block text-xs text-muted-foreground">{n.description}</span>
              </span>
              <Switch checked={value[n.key]} onCheckedChange={(checked) => onChange({ ...value, [n.key]: checked })} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
