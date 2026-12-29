"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteTrainingPortfolioAction } from "@/server/actions/training";

/** Supprime le portefeuille d'entraînement et tous ses ordres fictifs, après confirmation. */
export function DeleteTrainingButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const remove = () => {
    if (!window.confirm(`Supprimer le portefeuille d'entraînement « ${name} » et tous ses ordres fictifs ?`)) return;
    startTransition(async () => {
      const res = await deleteTrainingPortfolioAction(id);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Portefeuille supprimé.");
      router.push("/portefeuille");
    });
  };
  return (
    <Button variant="outline" size="lg" onClick={remove} disabled={pending}>
      <Trash2 /> Supprimer
    </Button>
  );
}
