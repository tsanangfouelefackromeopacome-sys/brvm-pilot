"use client";

import { Check, Plus } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleWatchedSectorAction } from "@/server/actions/watchlist";

/** Choix des secteurs suivis : un bouton par secteur coté, état enregistré pour le membre. */
export function SectorPicker({ sectors, followed }: { sectors: { name: string; count: number }[]; followed: string[] }) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(followed, (state: string[], sector: string) =>
    state.includes(sector) ? state.filter((s) => s !== sector) : [...state, sector],
  );

  const toggle = (sector: string) =>
    startTransition(async () => {
      setOptimistic(sector);
      const res = await toggleWatchedSectorAction(sector);
      if (!res.ok) toast.error(res.error);
      else toast.success(res.data?.followed ? `Secteur « ${sector} » ajouté à votre sélection` : `Secteur « ${sector} » retiré de votre sélection`);
    });

  return (
    <ul className="flex flex-wrap gap-2" aria-label="Secteurs de la cote">
      {sectors.map((s) => {
        const on = optimistic.includes(s.name);
        return (
          <li key={s.name}>
            <button
              type="button"
              onClick={() => toggle(s.name)}
              disabled={pending}
              aria-pressed={on}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-70",
                on ? "border-gold/60 bg-gold/15 text-foreground" : "hover:bg-muted",
              )}
            >
              {on ? <Check className="size-3.5 text-gold-text" aria-hidden /> : <Plus className="size-3.5 text-muted-foreground" aria-hidden />}
              {s.name}
              <span className="text-xs text-muted-foreground">{s.count}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
