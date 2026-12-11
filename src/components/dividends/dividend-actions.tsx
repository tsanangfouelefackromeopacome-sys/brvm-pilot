"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteDividendPaymentAction } from "@/server/actions/dividends";
import { PaymentDialog, type PaymentPrefill } from "./payment-form";

type Securities = { id: string; symbol: string; name: string }[];

export function AddPaymentButton({
  securities,
  defaultPortfolioId,
  prefill,
  label = "Enregistrer un dividende perçu",
  variant = "default",
}: {
  securities: Securities;
  defaultPortfolioId: string | null;
  prefill?: PaymentPrefill;
  label?: string;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={variant === "default" ? "lg" : "sm"} onClick={() => setOpen(true)}>
        {variant === "default" && <Plus />} {label}
      </Button>
      <PaymentDialog open={open} onOpenChange={setOpen} securities={securities} prefill={prefill} defaultPortfolioId={defaultPortfolioId} />
    </>
  );
}

export function DeletePaymentButton({ id, label }: { id: string; label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Supprimer ${label}`}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Supprimer ${label} ?`)) return;
        startTransition(async () => {
          const res = await deleteDividendPaymentAction(id);
          if (res.ok) toast.success(res.message ?? "Supprimé.");
          else toast.error(res.error);
        });
      }}
    >
      <Trash2 className="text-negative" />
    </Button>
  );
}
