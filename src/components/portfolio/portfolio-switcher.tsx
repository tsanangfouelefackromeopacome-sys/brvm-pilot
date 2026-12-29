"use client";

import { FolderPlus, GraduationCap, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { CreateTrainingButton } from "@/components/training/create-training-dialog";
import { createPortfolioAction } from "@/server/actions/portfolio";
import type { TrainingSgiOption } from "@/server/queries/training";
import type { PortfolioOption } from "./types";

export function PortfolioSwitcher({
  portfolios,
  current,
  training = [],
  currentTraining = null,
  trainingSgis = [],
  openTraining = false,
}: {
  portfolios: PortfolioOption[];
  current: string | null;
  /** Portefeuilles d'entraînement (argent fictif), affichés à part */
  training?: PortfolioOption[];
  currentTraining?: string | null;
  trainingSgis?: TrainingSgiOption[];
  /** Ouvre directement la fenêtre d'entraînement (lien depuis l'Académie) */
  openTraining?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createPortfolioAction({ name });
      if (!res.ok) return setError(res.error);
      toast.success(res.message ?? "Portefeuille créé.");
      setOpen(false);
      setName("");
      router.push(`/portefeuille?p=${res.data?.id}`);
    });
  };

  const chip = (href: string, label: string, active: boolean, fictive = false) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
        fictive && "border-dashed",
        active ? "border-gold bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {fictive && <GraduationCap className="size-3.5" aria-hidden />}
      {label}
      {fictive && <span className="sr-only"> (entraînement, argent fictif)</span>}
    </Link>
  );
  const realSelected = currentTraining === null;

  return (
    <div className="relative flex items-center gap-2 overflow-x-auto pb-1">
      {portfolios.length > 1 && chip("/portefeuille", "Tous", realSelected && current === null)}
      {portfolios.map((p) => chip(`/portefeuille?p=${p.id}`, p.name, realSelected && (current === p.id || (portfolios.length === 1 && current === null))))}
      {training.map((p) => chip(`/portefeuille?e=${p.id}`, p.name, currentTraining === p.id, true))}
      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
        <FolderPlus /> Nouveau portefeuille
      </Button>
      <CreateTrainingButton sgis={trainingSgis} count={training.length} defaultOpen={openTraining} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={create} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Nouveau portefeuille</DialogTitle>
              <DialogDescription>Séparez par exemple un compte titres personnel et un compte « retraite » ou « enfants ».</DialogDescription>
            </DialogHeader>
            <Field id="portfolio-name" label="Nom du portefeuille" error={error ?? undefined}>
              <Input id="portfolio-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="h-10" autoFocus />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={pending || !name.trim()}>
                {pending && <Loader2 className="animate-spin" />} Créer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
