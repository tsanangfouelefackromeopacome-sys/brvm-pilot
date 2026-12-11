"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/server/actions/types";

/**
 * Bouton d'action administrateur (avec confirmation optionnelle).
 * `action` est une Server Action liée côté serveur (ex. deletePostAction.bind(null, id)).
 */
export function ConfirmActionButton({
  action,
  label,
  confirmTitle,
  confirmText,
  variant = "outline",
  destructive,
}: {
  action: () => Promise<ActionResult<unknown>>;
  label: string;
  confirmTitle?: string;
  confirmText?: string;
  variant?: "outline" | "ghost" | "default";
  destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(res.message ?? "Opération effectuée.");
        setOpen(false);
      } else toast.error(res.error);
    });

  const btn = (
    <Button
      type="button"
      size="sm"
      variant={destructive ? "outline" : variant}
      className={destructive ? "text-negative hover:text-negative" : undefined}
      disabled={pending}
      onClick={confirmTitle ? () => setOpen(true) : run}
    >
      {label}
    </Button>
  );
  if (!confirmTitle) return btn;
  return (
    <>
      {btn}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmTitle}</DialogTitle>
            {confirmText && <DialogDescription>{confirmText}</DialogDescription>}
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Annuler
            </Button>
            <Button type="button" variant={destructive ? "destructive" : "default"} onClick={run} disabled={pending}>
              {pending ? "En cours…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
