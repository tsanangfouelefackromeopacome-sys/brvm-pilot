"use client";

import { AlertTriangle, CheckCircle2, FileUp, Loader2, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IMPORT_ACCEPT, prepareUpload, uploadTooLarge } from "@/lib/client/prepare-upload";
import { resolveFeeSchedule } from "@/lib/finance/fee-context";
import { computeFees } from "@/lib/finance/fees";
import { formatDate, formatFCFA } from "@/lib/format";
import type { ReviewLine } from "@/lib/import/statement";
import { cn } from "@/lib/utils";
import { analyzeStatementAction, importStatementAction, type StatementAnalysis } from "@/server/actions/statement-import";
import type { PortfolioOption } from "./types";
import { useFeeContext } from "./use-fee-context";

interface Row extends Omit<ReviewLine, "quantity" | "unitPrice" | "fees"> {
  quantity: string;
  unitPrice: string;
  fees: string;
  feesComputed: boolean;
}

const DOC_LABEL: Record<StatementAnalysis["documentType"], string> = {
  releve_portefeuille: "Relevé de portefeuille",
  historique_operations: "Historique des opérations",
  avis_opere: "Avis d'opéré",
  autre: "Document",
};

const str = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
const num = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};
const today = () => new Date().toISOString().slice(0, 10);

export function StatementImport({
  portfolios,
  defaultPortfolioId,
  securities,
  aiAvailable,
  importsLeft,
}: {
  portfolios: PortfolioOption[];
  defaultPortfolioId: string;
  securities: { id: string; symbol: string; name: string }[];
  aiAvailable: boolean;
  importsLeft: number;
}) {
  const [portfolioId, setPortfolioId] = useState(defaultPortfolioId);
  const [left, setLeft] = useState(importsLeft);
  const [analysis, setAnalysis] = useState<StatementAnalysis | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [broker, setBroker] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [reading, startReading] = useTransition();
  const [saving, startSaving] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const { ctx } = useFeeContext();

  if (!portfolios.length) return <FormAlert kind="error">Aucun portefeuille : créez-en un depuis la page Portefeuille.</FormAlert>;

  function analyze() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Choisissez d'abord votre relevé (photo, capture d'écran, PDF, Excel ou CSV).");
      return;
    }
    setError(null);
    setDone(null);
    startReading(async () => {
      const prepared = await prepareUpload(file);
      if (uploadTooLarge(prepared)) {
        setError("Fichier trop volumineux (4 Mo au maximum). Pour un PDF, n'envoyez que les pages utiles.");
        return;
      }
      const fd = new FormData();
      fd.set("fichier", prepared);
      fd.set("portefeuille", portfolioId);
      const res = await analyzeStatementAction(fd);
      setLeft((n) => Math.max(0, n - 1));
      if (!res.ok || !res.data) {
        setError(res.ok ? "Lecture impossible." : res.error);
        return;
      }
      const a = res.data;
      // Frais absents du document : calculés d'après votre tarif ou la grille de votre SGI, s'ils sont connus
      const resolved = ctx ? resolveFeeSchedule(a.broker, ctx) : null;
      setAnalysis(a);
      setBroker(a.broker ?? "");
      setRows(
        a.lines.map((l) => {
          let fees = l.fees;
          let feesComputed = false;
          if (!l.fromPosition && fees === 0 && resolved && l.quantity && l.unitPrice) {
            const est = computeFees(l.side, l.quantity * l.unitPrice, resolved.schedule);
            if (est) {
              fees = est.total;
              feesComputed = true;
            }
          }
          return { ...l, quantity: str(l.quantity), unitPrice: str(l.unitPrice), fees: str(fees), feesComputed };
        }),
      );
      if (!a.lines.length) setError("Aucune ligne d'action n'a été trouvée dans ce document.");
      else toast.success(`${a.lines.length} ligne(s) lue(s) : vérifiez-les avant de les ajouter.`);
    });
  }

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const selected = rows.filter((r) => r.include);
  const incomplete = selected.filter((r) => !r.securityId || !num(r.quantity) || !num(r.unitPrice) || !r.date);

  function save() {
    setError(null);
    if (!selected.length) {
      setError("Cochez au moins une ligne à importer.");
      return;
    }
    if (incomplete.length) {
      setError(`${incomplete.length} ligne(s) cochée(s) incomplète(s) : choisissez la société et indiquez la date, la quantité et le prix.`);
      return;
    }
    startSaving(async () => {
      const res = await importStatementAction({
        portfolioId,
        broker: broker.trim() || null,
        documentDate: analysis?.documentDate ?? null,
        lines: selected.map((r) => ({
          securityId: r.securityId,
          side: r.side,
          fromPosition: r.fromPosition,
          date: r.date,
          quantity: r.quantity.replace(/\s/g, ""),
          unitPrice: r.unitPrice.replace(/\s/g, "").replace(",", "."),
          fees: (r.fees || "0").replace(/\s/g, "").replace(",", "."),
        })),
      });
      if (res.ok) {
        toast.success(res.message ?? "Import terminé.");
        setDone(res.data?.count ?? selected.length);
        setAnalysis(null);
        setRows([]);
        if (fileRef.current) fileRef.current.value = "";
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="space-y-5">
      {error && <FormAlert kind="error">{error}</FormAlert>}
      {done !== null && (
        <div role="status" className="flex flex-col gap-3 rounded-xl border border-positive/30 bg-positive-soft p-4 text-sm text-positive sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4" aria-hidden /> {done} opération(s) ajoutée(s) à votre portefeuille.
          </p>
          <Link href={`/portefeuille?p=${portfolioId}`} className={buttonVariants({ size: "sm" })}>
            Voir mon portefeuille
          </Link>
        </div>
      )}

      {!analysis && (
        <section className="space-y-4 rounded-xl border p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <Sparkles className="size-4 text-gold-text" aria-hidden /> 1. Envoyer le document
          </h2>
          {!aiAvailable ? (
            <FormAlert kind="error">La lecture par l&apos;IA n&apos;est pas disponible pour le moment. Vous pouvez saisir vos opérations depuis la page Portefeuille.</FormAlert>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {portfolios.length > 1 && (
                  <Field id="import-portefeuille" label="Portefeuille à remplir">
                    <NativeSelect id="import-portefeuille" value={portfolioId} onChange={(e) => setPortfolioId(e.target.value)}>
                      {portfolios.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                )}
                <Field id="import-fichier" label="Relevé, capture d'écran ou avis d'opéré" className={portfolios.length > 1 ? "" : "sm:col-span-2"}>
                  <Input id="import-fichier" ref={fileRef} type="file" accept={IMPORT_ACCEPT} className="h-10 text-sm" />
                </Field>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                <li>Formats acceptés : photo ou capture d&apos;écran (JPG, PNG, WEBP), PDF, Excel (XLSX, XLS) ou CSV, 4 Mo au maximum.</li>
                <li>Le fichier est lu puis oublié : il n&apos;est pas conservé.</li>
                <li>Relevé de portefeuille : chaque titre est repris comme un achat au prix de revient (PRU), à la date du relevé.</li>
                <li>{left > 0 ? `${left} lecture(s) restante(s) aujourd'hui.` : "Limite du jour atteinte : réessayez demain."}</li>
              </ul>
              <Button onClick={analyze} disabled={reading || left <= 0 || !portfolioId}>
                {reading ? <Loader2 className="animate-spin" /> : <FileUp />} {reading ? "Lecture du document… (jusqu'à une minute)" : "Lire le document"}
              </Button>
            </>
          )}
        </section>
      )}

      {analysis && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-semibold">2. Vérifier les lignes</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {DOC_LABEL[analysis.documentType]}
                {analysis.documentDate ? ` du ${formatDate(analysis.documentDate)}` : ""} — {rows.length} ligne(s) lue(s), {selected.length} cochée(s). Corrigez si besoin : l&apos;IA peut se tromper.
              </p>
            </div>
            <Field id="import-sgi" label="SGI" optional className="sm:w-64">
              <Input id="import-sgi" className="h-10" value={broker} onChange={(e) => setBroker(e.target.value)} list="import-sgi-liste" />
              <datalist id="import-sgi-liste">
                {ctx?.brokers.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>
            </Field>
          </div>

          <ol className="space-y-3">
            {rows.map((r, i) => {
              const total = num(r.quantity) && num(r.unitPrice) ? num(r.quantity)! * num(r.unitPrice)! : null;
              return (
                <li key={r.key} className={cn("rounded-xl border p-3 sm:p-4", r.include ? "border-gold/40" : "opacity-75")}>
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <label className="flex min-w-0 items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--gold)]" checked={r.include} onChange={(e) => update(r.key, { include: e.target.checked })} />
                      <span className="min-w-0">
                        <span className="font-medium">Ligne {i + 1}</span>
                        <span className="block truncate text-xs text-muted-foreground" title={r.label}>
                          Sur le document : {r.label || "—"}
                          {r.fromPosition ? " (position détenue)" : ""}
                        </span>
                      </span>
                    </label>
                    <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-negative" aria-label={`Retirer la ligne ${i + 1}`}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-6">
                    <Field id={`${r.key}-societe`} label="Société" className="sm:col-span-2">
                      <NativeSelect id={`${r.key}-societe`} value={r.securityId ?? ""} onChange={(e) => update(r.key, { securityId: e.target.value || null })}>
                        <option value="">Choisir…</option>
                        {securities.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.symbol} — {s.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <Field id={`${r.key}-sens`} label="Opération">
                      <NativeSelect id={`${r.key}-sens`} value={r.side} onChange={(e) => update(r.key, { side: e.target.value as Row["side"] })}>
                        <option value="achat">{r.fromPosition ? "Achat (position)" : "Achat"}</option>
                        <option value="vente">Vente</option>
                      </NativeSelect>
                    </Field>
                    <Field id={`${r.key}-date`} label="Date">
                      <Input id={`${r.key}-date`} type="date" max={today()} className="h-10" value={r.date} onChange={(e) => update(r.key, { date: e.target.value })} />
                    </Field>
                    <Field id={`${r.key}-qte`} label="Quantité">
                      <Input id={`${r.key}-qte`} inputMode="numeric" className="tabular h-10" value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value })} />
                    </Field>
                    <Field id={`${r.key}-prix`} label={r.fromPosition ? "Prix de revient (FCFA)" : "Prix (FCFA)"}>
                      <Input id={`${r.key}-prix`} inputMode="decimal" className="tabular h-10" value={r.unitPrice} onChange={(e) => update(r.key, { unitPrice: e.target.value })} />
                    </Field>
                    <Field id={`${r.key}-frais`} label="Frais (FCFA)" hint={r.feesComputed ? "Calculés selon votre tarif : absents du document." : undefined} className="sm:col-span-2">
                      <Input id={`${r.key}-frais`} inputMode="decimal" className="tabular h-10" value={r.fees} onChange={(e) => update(r.key, { fees: e.target.value, feesComputed: false })} />
                    </Field>
                    <p className="self-end text-xs text-muted-foreground sm:col-span-4 sm:pb-2.5">{total ? `Montant brut : ${formatFCFA(total, { decimals: 2 })}` : ""}</p>
                  </div>
                  {r.warnings.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-gold-text">
                      {r.warnings.map((w) => (
                        <li key={w} className="flex gap-1.5">
                          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> {w}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>

          {analysis.ignored.length > 0 && (
            <details className="rounded-xl border p-3 text-sm">
              <summary className="cursor-pointer font-medium">Éléments non repris ({analysis.ignored.length})</summary>
              <p className="mt-2 text-xs text-muted-foreground">Obligations, OPCVM, espèces, totaux… : à saisir ailleurs si besoin.</p>
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
                {analysis.ignored.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setAnalysis(null);
                setRows([]);
                setError(null);
              }}
              disabled={saving}
            >
              Changer de document
            </Button>
            <Button onClick={save} disabled={saving || !selected.length}>
              {saving && <Loader2 className="animate-spin" />} Ajouter {selected.length} opération(s) au portefeuille
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
