"use client";

import { Loader2, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { EditableTransaction, PortfolioOption, SecurityOption } from "./types";

/**
 * Le formulaire (validation, champs) n'est téléchargé qu'à l'ouverture de la fenêtre :
 * la page du portefeuille s'affiche plus vite sur téléphone. Le code est préchargé dès que
 * le doigt ou la souris approche du bouton.
 */
const loadForm = () => import("./transaction-form");
const TransactionForm = dynamic(() => loadForm().then((m) => m.TransactionForm), {
  loading: () => (
    <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden /> Chargement du formulaire…
    </p>
  ),
});

export function AddTransactionButton({
  securities,
  portfolios,
  defaultPortfolioId,
}: {
  securities: SecurityOption[];
  portfolios: PortfolioOption[];
  defaultPortfolioId: string;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const presetSymbol = params.get("titre")?.toUpperCase();
  const presetId = securities.find((s) => s.symbol === presetSymbol)?.id;
  const [open, setOpen] = useState(params.get("ajouter") === "1");

  const close = () => {
    setOpen(false);
    if (params.get("ajouter")) router.replace(pathname, { scroll: false });
  };

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)} onPointerEnter={loadForm} onFocus={loadForm} onTouchStart={loadForm}>
        <Plus /> Ajouter une transaction
      </Button>
      <TransactionDialog
        open={open}
        onOpenChange={(o) => (o ? setOpen(true) : close())}
        securities={securities}
        portfolios={portfolios}
        defaultPortfolioId={defaultPortfolioId}
        defaultSecurityId={presetId}
      />
    </>
  );
}

export function TransactionDialog({
  open,
  onOpenChange,
  initial,
  ...props
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  securities: SecurityOption[];
  portfolios: PortfolioOption[];
  defaultPortfolioId: string;
  defaultSecurityId?: string;
  initial?: EditableTransaction;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Modifier la transaction" : "Nouvelle transaction"}</DialogTitle>
          <DialogDescription>
            Reportez les informations de votre avis d'opéré. Les calculs (prix moyen, plus-values) se mettent à jour automatiquement.
          </DialogDescription>
        </DialogHeader>
        {open && <TransactionForm {...props} initial={initial} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
