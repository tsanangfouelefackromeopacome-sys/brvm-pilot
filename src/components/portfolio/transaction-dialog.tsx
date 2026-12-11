"use client";

import { Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TransactionForm } from "./transaction-form";
import type { EditableTransaction, PortfolioOption, SecurityOption } from "./types";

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
      <Button size="lg" onClick={() => setOpen(true)}>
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
