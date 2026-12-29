"use client";

import { GraduationCap, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TRAINING_LIMITS } from "@/lib/finance/training";
import { formatFCFA } from "@/lib/format";
import { createTrainingPortfolioAction } from "@/server/actions/training";
import type { TrainingSgiOption } from "@/server/queries/training";

const pct = (n: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n)} %`;

/** Bouton « S'entraîner » + fenêtre d'ouverture d'un portefeuille d'argent fictif. */
export function CreateTrainingButton({ sgis, count, defaultOpen = false }: { sgis: TrainingSgiOption[]; count: number; defaultOpen?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [name, setName] = useState(count === 0 ? "Entraînement" : `Entraînement ${count + 1}`);
  const [cash, setCash] = useState(String(TRAINING_LIMITS.defaultCash));
  const [sgi, setSgi] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const full = count >= TRAINING_LIMITS.maxPortfolios;
  const chosen = sgis.find((s) => s.id === sgi);
  // Fenêtre ouverte depuis une leçon (?entrainement=nouveau) : on retire le paramètre à la fermeture
  const close = () => {
    setOpen(false);
    if (defaultOpen) router.replace("/portefeuille", { scroll: false });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createTrainingPortfolioAction({ name, startingCash: cash.replace(/\s/g, ""), brokerActorId: sgi });
      if (!res.ok) return setError(res.error);
      toast.success(res.message ?? "Portefeuille d'entraînement ouvert.");
      setOpen(false);
      router.push(`/portefeuille?e=${res.data?.id}`);
    });
  };

  return (
    <>
      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
        <GraduationCap /> {count === 0 ? "S'entraîner" : "Nouvel entraînement"}
      </Button>
      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="grid gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>S&apos;entraîner avec de l&apos;argent fictif</DialogTitle>
              <DialogDescription>
                Achetez et vendez de vraies actions de la BRVM sans risquer d&apos;argent : chaque ordre est exécuté au cours de clôture officiel de la dernière séance (Bulletin Officiel de la Cote), avec les frais
                réels de la SGI choisie. Ce portefeuille n&apos;est jamais additionné à vos vrais portefeuilles.
              </DialogDescription>
            </DialogHeader>
            {full ? (
              <p className="rounded-lg border bg-muted/30 p-3 text-sm">
                Vous avez déjà {TRAINING_LIMITS.maxPortfolios} portefeuilles d&apos;entraînement : supprimez-en un pour en ouvrir un autre.
              </p>
            ) : sgis.length === 0 ? (
              <p className="rounded-lg border bg-muted/30 p-3 text-sm">Les grilles tarifaires des SGI ne sont pas encore disponibles : l&apos;entraînement s&apos;ouvrira dès qu&apos;elles seront enregistrées.</p>
            ) : (
              <>
                <Field id={`${id}-nom`} label="Nom du portefeuille">
                  <Input id={`${id}-nom`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-10" />
                </Field>
                <Field id={`${id}-capital`} label="Capital fictif de départ (FCFA)" hint="Entre 50 000 et 50 000 000 FCFA.">
                  <Input id={`${id}-capital`} inputMode="numeric" value={cash} onChange={(e) => setCash(e.target.value)} aria-describedby={`${id}-capital-aide`} className="h-10" />
                </Field>
                <div className="-mt-2 flex flex-wrap gap-2">
                  {TRAINING_LIMITS.cashPresets.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setCash(String(v))}
                      aria-pressed={Number(cash.replace(/\s/g, "")) === v}
                      className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-gold aria-pressed:bg-gold-soft aria-pressed:text-gold-text"
                    >
                      {formatFCFA(v)}
                    </button>
                  ))}
                </div>
                <Field id={`${id}-sgi`} label="SGI dont les frais s'appliquent" hint={chosen ? `Courtage ${pct(chosen.buyPct)} à l'achat, ${pct(chosen.sellPct)} à la vente${chosen.marketFeesIncluded ? " (commissions BRVM et DC/BR incluses)" : ", plus BRVM 0,2 % et DC/BR 0,1 %"} · ${chosen.sourceShort}` : "Les frais de chaque ordre suivent sa grille homologuée."}>
                  <NativeSelect id={`${id}-sgi`} value={sgi} onChange={(e) => setSgi(e.target.value)} aria-describedby={`${id}-sgi-aide`}>
                    <option value="">Choisir une SGI…</option>
                    {sgis.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.country ? ` (${s.country})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {error && (
                  <p role="alert" className="text-sm text-negative">
                    {error}
                  </p>
                )}
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                {full || sgis.length === 0 ? "Fermer" : "Annuler"}
              </Button>
              {!full && sgis.length > 0 && (
                <Button type="submit" disabled={pending || !name.trim() || !sgi}>
                  {pending && <Loader2 className="animate-spin" />} Ouvrir le portefeuille
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
