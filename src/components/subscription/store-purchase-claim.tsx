"use client";

import { CheckCircle2, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { claimStorePurchaseAction } from "@/server/actions/subscription";

interface ShopLink {
  code: string;
  name: string;
  priceLabel: string;
  url: string;
}

/**
 * Activation d'un achat de la boutique : le membre saisit le numéro de commande reçu
 * par e-mail. Vente confirmée par la boutique → accès actif 12 mois ; sinon le numéro
 * est enregistré et l'accès s'active dès la confirmation (ou par le fondateur).
 */
export function StorePurchaseClaim({ shops, accountEmail, autoByEmail, defaultPlan }: { shops: ShopLink[]; accountEmail: string; autoByEmail: boolean; defaultPlan?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [plan, setPlan] = useState(shops.find((s) => s.code === defaultPlan)?.code ?? shops[0]?.code ?? "premium");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await claimStorePurchaseAction(code, plan);
      if (res.ok) {
        setDone(res.message ?? "Accès activé.");
        toast.success(res.message);
        router.refresh();
      } else setError(res.error);
    });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-muted/40 p-4 text-sm">
        <p className="font-medium">1. Achetez sur la boutique sécurisée</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {shops.map((s) => (
            <a key={s.code} href={s.url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ size: "sm", variant: s.code === "premium" ? "default" : "outline" }), "h-auto min-h-8 w-full whitespace-normal py-1.5 text-left sm:w-auto")}>
              {s.name} — {s.priceLabel} <ExternalLink aria-hidden />
              <span className="sr-only">(Chariow, nouvel onglet)</span>
            </a>
          ))}
        </div>
        {autoByEmail && (
          <p className="mt-3 text-muted-foreground">
            Astuce : achetez avec l'adresse e-mail de ce compte (<span className="font-medium break-all text-foreground">{accountEmail}</span>) et votre accès s'active tout seul, en général en moins d'une minute.
          </p>
        )}
        <p className="mt-4 font-medium">{autoByEmail ? "2. Pas encore activé ? Saisissez votre numéro de commande" : "2. Saisissez votre numéro de commande"}</p>
        <p className="mt-1 text-muted-foreground">
          Il figure dans l'e-mail de confirmation envoyé par la boutique et commence par « SAL » (ou « sal_ »). Chaque achat a son propre numéro, qui n'active qu'un seul compte. Si la boutique a déjà confirmé la vente, l'accès est immédiat ; sinon il s'active tout seul dès sa confirmation, ou après vérification par le fondateur. Chaque achat donne 12 mois d'accès.
        </p>
      </div>

      {done ? (
        <FormAlert kind="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-4" aria-hidden /> {done}
          </span>
        </FormAlert>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {error && <FormAlert kind="error">{error}</FormAlert>}
          <div className={cn("grid gap-4", shops.length > 1 && "sm:grid-cols-2")}>
            {shops.length > 1 && (
              <Field id="store-plan" label="Offre achetée">
                <NativeSelect id="store-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
                  {shops.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} — {s.priceLabel}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <Field id="store-code" label="Numéro de commande">
              <Input id="store-code" name="code" className="h-10" autoComplete="off" spellCheck={false} placeholder="Ex. : SAL… (voir l'e-mail de la boutique)" value={code} onChange={(e) => setCode(e.target.value)} maxLength={80} required />
            </Field>
          </div>
          <Button type="submit" disabled={pending || code.trim().length < 4}>
            {pending ? "Vérification…" : "Activer mon accès"}
          </Button>
        </form>
      )}
    </div>
  );
}
