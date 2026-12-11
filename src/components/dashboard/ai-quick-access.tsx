"use client";

import { Bot, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SUGGESTIONS = ["Qu'est-ce qu'une SGI ?", "Comment calculer un rendement ?", "C'est quoi le PER ?"];

export function AiQuickAccess() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const go = (question: string) => {
    const text = question.trim();
    if (text) router.push(`/assistant?q=${encodeURIComponent(text.slice(0, 500))}`);
  };
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="flex gap-2"
      >
        <label htmlFor="ai-quick" className="sr-only">Poser une question à l&apos;assistant</label>
        <div className="relative flex-1">
          <Bot className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gold-text" aria-hidden />
          <Input id="ai-quick" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Posez votre question…" className="h-10 pl-9" maxLength={500} />
        </div>
        <Button type="submit" size="icon-lg" className="size-10" aria-label="Envoyer la question">
          <Send />
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => go(s)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
