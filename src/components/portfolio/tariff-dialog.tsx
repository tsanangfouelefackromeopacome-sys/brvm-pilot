"use client";

import { FileUp, Loader2, Sparkles } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { IMPORT_ACCEPT, prepareUpload, uploadTooLarge } from "@/lib/client/prepare-upload";
import { MARKET_FEES, computeFees, type FeeSchedule } from "@/lib/finance/fees";
import { formatFCFA } from "@/lib/format";
import { cn } from "@/lib/utils";
import { analyzeTariffAction, saveBrokerTariffAction, saveMyTariffAction, type BrokerOption } from "@/server/actions/fees";

interface FormState {
  brokerName: string;
  marketActorId: string;
  mode: FeeSchedule["mode"];
  buyPct: string;
  sellPct: string;
  minCommission: string;
  taxPct: string;
  marketFeesIncluded: boolean;
  isDefault: boolean;
  sourceLabel: string;
  sourceUrl: string;
  effectiveDate: string;
  note: string;
  /** Administration : taux de la grille = plafonds homologués */
  isMax: boolean;
  exclTax: boolean;
}

const str = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const toNum = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};

/**
 * Tarif de courtage : saisie ou lecture par l'IA de la fiche de tarification (ou d'un avis d'opéré).
 *  - « user » : tarif personnel, utilisé pour pré-remplir les frais de ses opérations ;
 *  - « admin » : grille officielle d'une SGI, proposée à tous ses clients (source obligatoire).
 */
export function TariffDialog({
  open,
  onOpenChange,
  variant = "user",
  brokers,
  initialBroker,
  initialSchedule,
  initialActorId,
  initialSource,
  aiAvailable,
  importsLeft,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant?: "user" | "admin";
  brokers: BrokerOption[];
  initialBroker?: string | null;
  initialSchedule?: FeeSchedule | null;
  initialActorId?: string | null;
  /** Administration : source de la grille déjà enregistrée */
  initialSource?: { label: string; url: string | null; date: string | null; note: string | null; isMax?: boolean; exclTax?: boolean };
  aiAvailable: boolean;
  importsLeft: number;
  onSaved?: () => void;
}) {
  const s = initialSchedule;
  const [form, setForm] = useState<FormState>({
    brokerName: initialBroker ?? "",
    marketActorId: initialActorId ?? "",
    mode: s?.mode ?? "global",
    buyPct: str(s?.buyPct),
    sellPct: str(s?.sellPct),
    minCommission: str(s?.minCommission),
    taxPct: s?.taxPct ? str(s.taxPct) : "",
    marketFeesIncluded: Boolean(s?.marketFeesIncluded),
    isDefault: false,
    sourceLabel: initialSource?.label ?? "",
    sourceUrl: initialSource?.url ?? "",
    effectiveDate: initialSource?.date ?? "",
    note: initialSource?.note ?? "",
    isMax: Boolean(initialSource?.isMax),
    exclTax: Boolean(initialSource?.exclTax),
  });
  const [source, setSource] = useState<"saisie" | "fiche_importee">("saisie");
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [reading, startReading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [left, setLeft] = useState(importsLeft);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const isAdmin = variant === "admin";

  const schedule: FeeSchedule | null =
    toNum(form.buyPct) !== null
      ? {
          mode: isAdmin ? "detail" : form.mode,
          buyPct: toNum(form.buyPct)!,
          sellPct: toNum(form.sellPct) ?? toNum(form.buyPct)!,
          minCommission: toNum(form.minCommission),
          taxPct: toNum(form.taxPct) ?? 0,
          marketFeesIncluded: form.marketFeesIncluded,
        }
      : null;
  const example = schedule ? computeFees("achat", 733 * 61, schedule) : null;

  function readFile() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Choisissez d'abord votre fiche (PDF, photo ou fichier Excel).");
      return;
    }
    setError(null);
    startReading(async () => {
      const prepared = await prepareUpload(file);
      if (uploadTooLarge(prepared)) {
        setError("Fichier trop volumineux (4 Mo au maximum).");
        return;
      }
      const fd = new FormData();
      fd.set("fichier", prepared);
      if (isAdmin) fd.set("pour", "grille_sgi");
      const res = await analyzeTariffAction(fd);
      setLeft((n) => Math.max(0, n - 1));
      if (!res.ok || !res.data) {
        setError(res.ok ? "Lecture impossible." : res.error);
        return;
      }
      const r = res.data;
      setNotes(r.notes);
      if (r.schedule) {
        setSource("fiche_importee");
        setForm((f) => ({
          ...f,
          brokerName: r.matchedName ?? r.brokerName ?? f.brokerName,
          marketActorId: r.marketActorId ?? f.marketActorId,
          mode: r.schedule!.mode,
          buyPct: str(r.schedule!.buyPct),
          sellPct: str(r.schedule!.sellPct),
          minCommission: str(r.schedule!.minCommission),
          taxPct: r.schedule!.taxPct ? str(r.schedule!.taxPct) : "",
          marketFeesIncluded: Boolean(r.schedule!.marketFeesIncluded),
          effectiveDate: r.documentDate ?? f.effectiveDate,
        }));
        toast.success("Fiche lue : vérifiez les taux avant d'enregistrer.");
      } else {
        toast.error("Aucun taux lisible : saisissez-le à la main.");
      }
    });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    // La fenêtre peut s'ouvrir depuis le formulaire d'opération : l'envoi ne doit pas remonter jusqu'à lui
    e.stopPropagation();
    setError(null);
    setFieldErrors({});
    const base = {
      mode: isAdmin ? "detail" : form.mode,
      buyPct: form.buyPct.replace(",", "."),
      sellPct: (form.sellPct || form.buyPct).replace(",", "."),
      minCommission: form.minCommission ? form.minCommission.replace(/\s/g, "").replace(",", ".") : null,
      taxPct: form.taxPct ? form.taxPct.replace(",", ".") : null,
      marketFeesIncluded: form.marketFeesIncluded,
    };
    startSaving(async () => {
      const res = isAdmin
        ? await saveBrokerTariffAction({
            ...base,
            marketActorId: form.marketActorId,
            sourceLabel: form.sourceLabel,
            sourceUrl: form.sourceUrl,
            effectiveDate: form.effectiveDate,
            note: form.note,
            commissionIsMax: form.isMax,
            pricesExclTax: form.exclTax,
          })
        : await saveMyTariffAction({ ...base, brokerName: form.brokerName, source, isDefault: form.isDefault });
      if (res.ok) {
        toast.success(res.message ?? "Tarif enregistré.");
        onSaved?.();
        onOpenChange(false);
      } else {
        setError(res.error);
        setFieldErrors(res.fieldErrors ?? {});
      }
    });
  }

  const fe = (k: string) => fieldErrors[k]?.[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isAdmin ? "Grille tarifaire d'une SGI" : "Mon tarif de courtage"}</DialogTitle>
          <DialogDescription>
            {isAdmin
              ? "Grille officielle publiée par la SGI : elle servira à pré-remplir les frais de ses clients. Indiquez toujours la source."
              : "Il sert à pré-remplir les frais de vos opérations. Vous pouvez toujours corriger le montant sur chaque opération."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" noValidate>
          {error && <FormAlert kind="error">{error}</FormAlert>}

          {aiAvailable && (
            <div className="space-y-2 rounded-lg border border-dashed p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <Sparkles className="size-4 text-gold-text" aria-hidden /> {isAdmin ? "Lire la grille avec l'IA" : "Importer ma fiche de tarification"}
              </p>
              <p className="text-xs text-muted-foreground">
                Grille tarifaire de la SGI{isAdmin ? "" : " ou un de vos avis d'opéré (le taux payé en est déduit)"} : PDF, photo ou fichier Excel, 4 Mo au maximum. Le fichier
                n&apos;est pas conservé. {left > 0 ? `${left} lecture(s) restante(s) aujourd'hui.` : "Limite du jour atteinte."}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input ref={fileRef} type="file" accept={IMPORT_ACCEPT} aria-label="Fiche de tarification" className="h-10 text-sm" />
                <Button type="button" variant="outline" onClick={readFile} disabled={reading || left <= 0}>
                  {reading ? <Loader2 className="animate-spin" /> : <FileUp />} {reading ? "Lecture…" : "Lire la fiche"}
                </Button>
              </div>
              {notes.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  {notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {isAdmin ? (
            <Field id="tarif-sgi" label="SGI" error={fe("marketActorId")}>
              <NativeSelect id="tarif-sgi" value={form.marketActorId} onChange={(e) => set("marketActorId", e.target.value)}>
                <option value="">Choisir la SGI…</option>
                {brokers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : (
            <Field id="tarif-sgi" label="SGI" error={fe("brokerName")}>
              <Input id="tarif-sgi" list="tarif-sgi-liste" className="h-10" value={form.brokerName} onChange={(e) => set("brokerName", e.target.value)} placeholder="Ex. : FGI, EIC, SGI Bénin…" />
              <datalist id="tarif-sgi-liste">
                {brokers.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>
            </Field>
          )}

          {!isAdmin && (
            <div role="radiogroup" aria-label="Type de tarif" className="grid grid-cols-2 gap-1 rounded-lg border p-1 text-sm">
              {(
                [
                  ["global", "Taux global (tout compris)"],
                  ["detail", "Détail de la grille"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={form.mode === value}
                  onClick={() => set("mode", value)}
                  className={cn("min-h-9 rounded-md px-2 font-medium transition-colors", form.mode === value ? "bg-gold-soft text-gold-text" : "text-muted-foreground hover:text-foreground")}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tarif-achat" label={form.mode === "global" && !isAdmin ? "Taux à l'achat (%)" : "Courtage SGI à l'achat (%)"} error={fe("buyPct")}>
              <Input id="tarif-achat" inputMode="decimal" className="tabular h-10" value={form.buyPct} onChange={(e) => set("buyPct", e.target.value)} placeholder="Ex. : 1" />
            </Field>
            <Field id="tarif-vente" label={form.mode === "global" && !isAdmin ? "Taux à la vente (%)" : "Courtage SGI à la vente (%)"} error={fe("sellPct")} hint="Vide = même taux qu'à l'achat.">
              <Input id="tarif-vente" inputMode="decimal" className="tabular h-10" value={form.sellPct} onChange={(e) => set("sellPct", e.target.value)} />
            </Field>
            {(form.mode === "detail" || isAdmin) && (
              <>
                <Field id="tarif-min" label="Courtage minimum (FCFA)" optional error={fe("minCommission")}>
                  <Input id="tarif-min" inputMode="decimal" className="tabular h-10" value={form.minCommission} onChange={(e) => set("minCommission", e.target.value)} />
                </Field>
                <Field id="tarif-taxe" label="Taxe sur le courtage (%)" optional error={fe("taxPct")} hint="TVA, TAF… si la grille l'indique.">
                  <Input id="tarif-taxe" inputMode="decimal" className="tabular h-10" value={form.taxPct} onChange={(e) => set("taxPct", e.target.value)} />
                </Field>
                <label className="flex items-start gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" className="mt-0.5 size-4 accent-[var(--gold)]" checked={form.marketFeesIncluded} onChange={(e) => set("marketFeesIncluded", e.target.checked)} />
                  <span>
                    Le courtage inclut déjà les commissions BRVM ({MARKET_FEES.brvmPct} %) et DC/BR ({MARKET_FEES.dcbrPct} %)
                    <span className="block text-xs text-muted-foreground">Sinon elles sont ajoutées : 0,3 % en plus, payées par l&apos;acheteur comme par le vendeur.</span>
                  </span>
                </label>
                {isAdmin && (
                  <>
                    <label className="flex items-start gap-2 text-sm sm:col-span-2">
                      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--gold)]" checked={form.isMax} onChange={(e) => set("isMax", e.target.checked)} />
                      <span>
                        Taux maximum (plafond homologué)
                        <span className="block text-xs text-muted-foreground">
                          La SGI peut appliquer moins : le taux réellement payé par un client, déduit de ses opérations, passera avant.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-sm sm:col-span-2">
                      <input type="checkbox" className="mt-0.5 size-4 accent-[var(--gold)]" checked={form.exclTax} onChange={(e) => set("exclTax", e.target.checked)} />
                      <span>Taux hors taxes</span>
                    </label>
                  </>
                )}
              </>
            )}
          </div>

          {isAdmin && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="tarif-source" label="Source" error={fe("sourceLabel")} className="sm:col-span-2" hint="Ex. : Grille tarifaire publiée sur le site de la SGI, mise à jour 2026.">
                <Input id="tarif-source" className="h-10" value={form.sourceLabel} onChange={(e) => set("sourceLabel", e.target.value)} />
              </Field>
              <Field id="tarif-lien" label="Lien du document" optional error={fe("sourceUrl")}>
                <Input id="tarif-lien" type="url" className="h-10" value={form.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="https://…" />
              </Field>
              <Field id="tarif-date" label="Date de la grille" optional error={fe("effectiveDate")}>
                <Input id="tarif-date" type="date" className="h-10" value={form.effectiveDate} onChange={(e) => set("effectiveDate", e.target.value)} />
              </Field>
              <Field id="tarif-note" label="Remarque" optional error={fe("note")} className="sm:col-span-2">
                <Input id="tarif-note" className="h-10" value={form.note} onChange={(e) => set("note", e.target.value)} />
              </Field>
            </div>
          )}

          {!isAdmin && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--gold)]" checked={form.isDefault} onChange={(e) => set("isDefault", e.target.checked)} />
              SGI proposée par défaut pour mes nouvelles opérations
            </label>
          )}

          <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground" aria-live="polite">
            {example ? (
              <>
                Exemple : achat de 733 actions à 61 FCFA (44 713 FCFA) → frais <strong className="text-foreground">{formatFCFA(example.total, { decimals: 2 })}</strong> ({example.lines.map((l) => `${l.label} ${formatFCFA(l.amount, { decimals: 2 })}`).join(" + ")}).
              </>
            ) : (
              "Indiquez au moins le taux à l'achat."
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving || reading}>
              {saving && <Loader2 className="animate-spin" />} Enregistrer
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
