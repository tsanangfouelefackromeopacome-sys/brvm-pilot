"use client";

import { Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { suggestPostWithAiAction } from "@/server/actions/admin/cms";

export function AiSuggestForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-2 rounded-xl border border-gold/30 bg-gold-soft p-3 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await suggestPostWithAiAction(categoryId);
          if (res.ok) toast.success(res.message);
          else toast.error(res.error);
        });
      }}
    >
      <p className="flex items-center gap-2 text-sm font-medium sm:mr-auto">
        <Sparkles className="size-4 text-gold-text" aria-hidden /> Proposition rédigée par l'IA (brouillon à valider)
      </p>
      <label htmlFor="ai-category" className="sr-only">
        Catégorie
      </label>
      <NativeSelect id="ai-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="sm:w-56">
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </NativeSelect>
      <Button type="submit" variant="outline" className="h-10" disabled={pending || !categoryId}>
        {pending ? "Rédaction…" : "Proposer"}
      </Button>
    </form>
  );
}
