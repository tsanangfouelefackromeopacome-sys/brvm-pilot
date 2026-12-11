import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import { formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Trend({ value, className, showIcon = true }: { value: number | null | undefined; className?: string; showIcon?: boolean }) {
  if (value == null) return <span className={cn("text-muted-foreground", className)}>—</span>;
  const up = value > 0;
  const down = value < 0;
  const Icon = up ? TrendingUp : down ? TrendingDown : Minus;
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-1 font-medium",
        up && "text-positive",
        down && "text-negative",
        !up && !down && "text-muted-foreground",
        className,
      )}
    >
      {showIcon && <Icon className="size-3.5" aria-hidden />}
      {formatPct(value, { signed: true })}
    </span>
  );
}
