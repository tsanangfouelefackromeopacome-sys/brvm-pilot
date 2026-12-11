"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLE_LABEL, USER_ROLES } from "@/lib/validation/admin";
import { setUserRoleAction } from "@/server/actions/admin/users";

/** Changement de rôle (vérifié et journalisé en base). La promotion administrateur demande une confirmation. */
export function UserRoleControl({ userId, role, email, isSelf }: { userId: string; role: string; email: string; isSelf: boolean }) {
  const [value, setValue] = useState(role);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const apply = () =>
    startTransition(async () => {
      const res = await setUserRoleAction(userId, value);
      if (res.ok) toast.success(res.message ?? "Rôle mis à jour.");
      else {
        toast.error(res.error);
        setValue(role);
      }
      setConfirmOpen(false);
    });

  return (
    <div className="flex items-center gap-2">
      <NativeSelect
        aria-label={`Rôle de ${email}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={isSelf || pending}
        className="h-8 w-44 text-xs"
      >
        {USER_ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </NativeSelect>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isSelf || pending || value === role}
        onClick={() => (value === "administrateur" ? setConfirmOpen(true) : apply())}
      >
        {pending ? "…" : "Appliquer"}
      </Button>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Donner le rôle administrateur ?</DialogTitle>
            <DialogDescription>
              {email} pourra gérer les contenus, les comptes, les paiements et les messages. Ne l&apos;accordez qu&apos;à une personne de confiance.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} disabled={pending}>
              Annuler
            </Button>
            <Button type="button" onClick={apply} disabled={pending}>
              {pending ? "En cours…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
