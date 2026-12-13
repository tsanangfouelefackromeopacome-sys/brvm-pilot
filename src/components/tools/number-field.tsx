"use client";

import { Field } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** « 1 000 000 », « 1000000 » ou « 7,5 » → nombre ; chaîne vide ou invalide → NaN */
export function parseNumber(value: string): number {
  const cleaned = value.replace(/[\s  ]/g, "").replace(",", ".");
  if (!cleaned || !/^-?\d*\.?\d+$|^-?\d+\.$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

/**
 * Champ numérique tolérant (espaces de milliers, virgule décimale), avec unité affichée à droite.
 * Le texte saisi est conservé tel quel ; le calcul utilise parseNumber.
 */
export function NumberField({
  id,
  label,
  value,
  onChange,
  unit,
  hint,
  error,
  optional,
  decimal = true,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  decimal?: boolean;
  className?: string;
}) {
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional} className={className}>
      <div className="relative">
        <Input
          id={id}
          inputMode={decimal ? "decimal" : "numeric"}
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erreur` : hint ? `${id}-aide` : undefined}
          className={cn("tabular h-10", unit && "pr-16")}
        />
        {unit && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>}
      </div>
    </Field>
  );
}

/** Ligne de résultat : libellé à gauche, valeur à droite */
export function ResultLine({ label, value, strong, tone }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; tone?: "positive" | "negative" }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-1.5 text-sm", strong && "font-semibold")}>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className={cn("tabular text-right", tone === "positive" && "text-positive", tone === "negative" && "text-negative")}>{value}</dd>
    </div>
  );
}

/** Encadré « Comment c'est calculé » */
export function FormulaNote({ title = "Comment c'est calculé", children }: { title?: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border bg-muted/30 p-4 text-sm">
      <summary className="cursor-pointer font-medium marker:text-muted-foreground">{title}</summary>
      <div className="mt-3 space-y-2 text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </details>
  );
}
