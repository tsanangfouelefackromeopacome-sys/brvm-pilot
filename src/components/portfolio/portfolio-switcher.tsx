"use client";

import { FolderPlus, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createPortfolioAction } from "@/server/actions/portfolio";
import type { PortfolioOption } from "./types";

export function PortfolioSwitcher({ portfolios, current }: { portfolios: PortfolioOption[]; current: string | null }) {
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

  const chip = (href: string, label: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-sm leading-8 transition-colors",
        active ? "border-gold bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );

  return (
    <div className="relative flex items-center gap-2 overflow-x-auto pb-1">
      {portfolios.length > 1 && chip("/portefeuille", "Tous", current === null)}
      {portfolios.map((p) => chip(`/portefeuille?p=${p.id}`, p.name, current === p.id || (portfolios.length === 1 && current === null)))}
      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
        <FolderPlus /> Nouveau portefeuille
      </Button>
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
