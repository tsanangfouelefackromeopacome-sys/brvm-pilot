import type { LucideIcon } from "lucide-react";
import { InfoHint } from "@/components/common/info-hint";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  hint?: string;
  tone?: "default" | "positive" | "negative" | "gold";
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {label}
          {hint && <InfoHint text={hint} />}
        </p>
        {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
      </div>
      <p
        className={cn(
          "tabular mt-2 text-xl font-semibold tracking-tight sm:text-2xl",
          tone === "positive" && "text-positive",
          tone === "negative" && "text-negative",
          tone === "gold" && "text-gold-text",
        )}
      >
        {value}
      </p>
      {sub && <div className="tabular mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
