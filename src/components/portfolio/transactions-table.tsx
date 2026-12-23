"use client";

import { Loader2, Pencil, Split, Trash2 } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate, formatFCFA, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TradeSplitConversion } from "@/lib/finance/splits";
import { transactionAmounts } from "@/lib/finance/transaction-amounts";
import { deleteTransactionAction } from "@/server/actions/portfolio";
import { TransactionDialog } from "./transaction-dialog";
import type { EditableTransaction, PortfolioOption, SecurityOption } from "./types";

export interface TransactionListItem extends EditableTransaction {
  symbol: string;
  companyName: string;
  /** Équivalent en actions actuelles si un fractionnement est survenu depuis (affichage seul) */
  conversion?: TradeSplitConversion | null;
}

export function TransactionsTable({
  items,
  securities,
  portfolios,
  defaultPortfolioId,
}: {
  items: TransactionListItem[];
  securities: SecurityOption[];
  portfolios: PortfolioOption[];
  defaultPortfolioId: string;
}) {
  const [editing, setEditing] = useState<TransactionListItem | null>(null);
  const [deleting, setDeleting] = useState<TransactionListItem | null>(null);
  const [pending, startTransition] = useTransition();

  const confirmDelete = () =>
    startTransition(async () => {
      if (!deleting) return;
      const res = await deleteTransactionAction(deleting.id);
      if (res.ok) {
        toast.success(res.message ?? "Supprimée.");
        setDeleting(null);
      } else toast.error(res.error, { duration: 8000 });
    });

  return (
    <>
      <div className="relative -mx-1 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="px-1 py-2 text-left font-medium">Date</th>
              <th className="px-1 py-2 text-left font-medium">Opération</th>
              <th className="px-1 py-2 text-left font-medium">Société</th>
              <th className="px-1 py-2 text-right font-medium">Quantité</th>
              <th className="px-1 py-2 text-right font-medium">Prix unitaire</th>
              <th className="px-1 py-2 text-right font-medium">Frais</th>
              <th className="px-1 py-2 text-right font-medium">Montant total</th>
              <th className="px-1 py-2 text-left font-medium">SGI</th>
              <th className="px-1 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((t) => {
              const { total } = transactionAmounts(t.side, t.quantity, t.unitPrice, t.fees);
              return (
                <Fragment key={t.id}>
                  <tr className={cn("align-top", t.conversion && "border-b-0")}>
                    <td className="px-1 py-2.5 whitespace-nowrap">{formatDate(t.date)}</td>
                    <td className="px-1 py-2.5">
                      <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-medium", t.side === "achat" ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative")}>
                        {t.side === "achat" ? "Achat" : "Vente"}
                      </span>
                    </td>
                    <td className="px-1 py-2.5">
                      <Link href={`/marche/${t.symbol}`} className="font-medium hover:text-gold-text">
                        {t.symbol}
                      </Link>
                      {t.notes && <p className="max-w-[220px] truncate text-xs text-muted-foreground" title={t.notes}>{t.notes}</p>}
                    </td>
                    <td className="tabular px-1 py-2.5 text-right">{formatNumber(t.quantity)}</td>
                    <td className="tabular px-1 py-2.5 text-right">{formatFCFA(t.unitPrice, { decimals: 2 })}</td>
                    <td className="tabular px-1 py-2.5 text-right text-muted-foreground">{formatFCFA(t.fees, { decimals: 2 })}</td>
                    <td className="tabular px-1 py-2.5 text-right font-medium">{formatFCFA(total, { decimals: 2 })}</td>
                    <td className="px-1 py-2.5 text-xs text-muted-foreground">{t.broker ?? "—"}</td>
                    <td className="px-1 py-1.5 text-right whitespace-nowrap">
                      <Button variant="ghost" size="icon-sm" aria-label={`Modifier la transaction ${t.symbol} du ${formatDate(t.date)}`} onClick={() => setEditing(t)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Supprimer la transaction ${t.symbol} du ${formatDate(t.date)}`} onClick={() => setDeleting(t)}>
                        <Trash2 className="text-negative" />
                      </Button>
                    </td>
                  </tr>
                  {t.conversion && (
                    <tr>
                      <td colSpan={9} className="px-1 pb-2.5 text-xs text-muted-foreground">
                        <p className="flex items-start gap-1.5">
                          <Split className="mt-0.5 size-3.5 shrink-0 text-gold-text" aria-hidden />
                          <span>
                            {t.conversion.note} : prix équivalent {formatFCFA(t.conversion.unitPrice, { decimals: 2 })} par action, montant total inchangé. Le portefeuille compte cette transaction en
                            actions actuelles.
                          </span>
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <TransactionDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        initial={editing ?? undefined}
        securities={securities}
        portfolios={portfolios}
        defaultPortfolioId={defaultPortfolioId}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer cette transaction ?</DialogTitle>
            <DialogDescription>
              {deleting && (
                <>
                  {deleting.side === "achat" ? "Achat" : "Vente"} de {formatNumber(deleting.quantity)} {deleting.symbol} le {formatDate(deleting.date)}. Les calculs du portefeuille seront mis à jour. Cette action est
                  définitive.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={pending}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
