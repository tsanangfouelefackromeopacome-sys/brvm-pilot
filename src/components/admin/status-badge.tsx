import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS: Record<string, { label: string; className: string }> = {
  brouillon: { label: "Brouillon", className: "text-muted-foreground" },
  programme: { label: "Programmé", className: "border-gold/40 text-gold-text" },
  publie: { label: "Publié", className: "border-positive/40 text-positive" },
  depublie: { label: "Dépublié", className: "border-negative/40 text-negative" },
  archive: { label: "Archivé", className: "text-muted-foreground" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, className: "" };
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", s.className)}>
      {s.label}
    </Badge>
  );
}
