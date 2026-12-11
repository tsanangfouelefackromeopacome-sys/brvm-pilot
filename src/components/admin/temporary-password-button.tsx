"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setTemporaryPasswordAction } from "@/server/actions/admin/users";

/**
 * Dépannage d'un membre qui a oublié son mot de passe : l'administrateur génère un mot de passe
 * temporaire, affiché une seule fois, qu'il transmet au membre (WhatsApp, téléphone…).
 */
export function TemporaryPasswordButton({ userId, email }: { userId: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      // Le mot de passe disparaît de l'écran dès la fermeture.
      setPassword(null);
      setCopied(false);
    }
  };

  const generate = () =>
    startTransition(async () => {
      const res = await setTemporaryPasswordAction(userId);
      if (res.ok && res.data) setPassword(res.data.password);
      else if (!res.ok) toast.error(res.error);
    });

  const copy = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      toast.error("Copie impossible : sélectionnez le mot de passe et copiez-le à la main.");
    }
  };

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        Mot de passe temporaire
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="sm:max-w-md">
          {password ? (
            <>
              <DialogHeader>
                <DialogTitle>Mot de passe temporaire</DialogTitle>
                <DialogDescription>
                  Transmettez-le à {email} par un canal privé. Il ne sera plus affiché après fermeture de cette fenêtre.
                </DialogDescription>
              </DialogHeader>
              <div className="flex items-center gap-2">
                <code
                  data-testid="mot-de-passe-temporaire"
                  className="flex-1 select-all rounded-lg border bg-muted px-3 py-2 text-center font-mono text-lg tracking-wider"
                >
                  {password}
                </code>
                <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copier le mot de passe">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                Le membre se connecte avec ce mot de passe, puis le remplace dans <strong>Profil → Sécurité</strong>.
              </p>
              <DialogFooter>
                <Button type="button" onClick={() => close(false)}>
                  Terminé
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Donner un mot de passe temporaire ?</DialogTitle>
                <DialogDescription>
                  L&apos;ancien mot de passe de {email} ne fonctionnera plus. Faites-le uniquement à la demande du
                  membre, après avoir vérifié qu&apos;il s&apos;agit bien de lui.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => close(false)} disabled={pending}>
                  Annuler
                </Button>
                <Button type="button" onClick={generate} disabled={pending}>
                  {pending ? "En cours…" : "Générer"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
