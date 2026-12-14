"use client";

import { Star } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

const fr1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatRating(value: number) {
  return fr1.format(value);
}

/** Affichage d'une note sur 5 (étoiles partiellement remplies). */
export function Stars({ value, className, size = "size-3.5" }: { value: number; className?: string; size?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span role="img" aria-label={`${formatRating(value)} sur 5`} className={cn("relative inline-flex shrink-0", className)}>
      <span className="flex text-muted-foreground/40" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} className={size} />
        ))}
      </span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden text-gold" style={{ width: `${pct}%` }} aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} className={cn(size, "shrink-0 fill-current")} />
        ))}
      </span>
    </span>
  );
}

const LABELS = ["Très mauvais", "Mauvais", "Correct", "Bien", "Excellent"];

/** Choix d'une note de 1 à 5 étoiles (groupe de boutons radio, utilisable au clavier). */
export function StarInput({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (to: number) => {
    const v = Math.max(1, Math.min(5, to));
    onChange(v);
    refs.current[v - 1]?.focus();
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="radiogroup"
        aria-label="Votre note"
        className="flex"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            move((value || 0) + 1);
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            move((value || 2) - 1);
          }
        }}
      >
        {LABELS.map((label, i) => {
          const n = i + 1;
          const checked = value === n;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 5 : ${label}`}
              tabIndex={checked || (!value && n === 1) ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(n)}
              className="rounded-md p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <Star className={cn("size-7", n <= value ? "fill-current text-gold" : "text-muted-foreground/50")} aria-hidden />
            </button>
          );
        })}
      </div>
      <span className="text-xs text-muted-foreground" aria-hidden>
        {value ? LABELS[value - 1] : "Touchez une étoile"}
      </span>
    </div>
  );
}
