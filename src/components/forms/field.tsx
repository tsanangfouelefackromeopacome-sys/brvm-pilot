import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Champ de formulaire accessible : libellé, aide et message d'erreur reliés au contrôle. */
export function Field({
  id,
  label,
  error,
  hint,
  children,
  className,
  optional,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm">
        {label}
        {optional && <span className="ml-1 text-xs font-normal text-muted-foreground">(facultatif)</span>}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-aide`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-erreur`} role="alert" className="text-xs text-negative">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormAlert({ kind, children }: { kind: "error" | "success"; children: React.ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3.5 py-3 text-sm",
        kind === "error" ? "border-negative/30 bg-negative-soft text-negative" : "border-positive/30 bg-positive-soft text-positive",
      )}
    >
      {children}
    </div>
  );
}

export const inputClass = "h-10";
