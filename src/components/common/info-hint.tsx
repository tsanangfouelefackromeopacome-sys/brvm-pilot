"use client";

import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Explication contextuelle d'un indicateur (accessible au clic et au clavier, mobile compris). */
export function InfoHint({ text, label = "Explication" }: { text: string; label?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        className="inline-flex size-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={label}
      >
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-xs leading-relaxed">{text}</PopoverContent>
    </Popover>
  );
}
