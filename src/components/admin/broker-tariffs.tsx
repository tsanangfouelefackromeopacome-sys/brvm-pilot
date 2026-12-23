"use client";

import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { TariffDialog } from "@/components/portfolio/tariff-dialog";
import { Button } from "@/components/ui/button";
import { brokerShortName } from "@/lib/brokers/match";
import type { FeeSchedule } from "@/lib/finance/fees";
import { formatDate } from "@/lib/format";
import { deleteBrokerTariffAction } from "@/server/actions/fees";

export interface AdminBrokerTariff {
  marketActorId: string;
  name: string;
  schedule: FeeSchedule;
  sourceLabel: string;
  sourceUrl: string | null;
  effectiveDate: string | null;
  note: string | null;
  isMax: boolean;
  exclTax: boolean;
  /** decision_amf, sgi, releve, admin */
  sourceKind: string;
  lineCount: number;
}

const pct = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} %`;

/** Grilles officielles des SGI : servent à pré-remplir les frais des opérations de leurs clients. */
export function BrokerTariffsAdmin({ brokers, tariffs, aiAvailable }: { brokers: { id: string; name: string }[]; tariffs: AdminBrokerTariff[]; aiAvailable: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminBrokerTariff | "new" | null>(null);
  const [deleting, startDeleting] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function remove(t: AdminBrokerTariff) {
    if (!window.confirm(`Supprimer la grille de ${brokerShortName(t.name)} ?`)) return;
    setDeletingId(t.marketActorId);
    startDeleting(async () => {
      const res = await deleteBrokerTariffAction(t.marketActorId);
      if (res.ok) {
        toast.success(res.message ?? "Grille supprimée.");
        router.refresh();
      } else toast.error(res.error);
      setDeletingId(null);
    });
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Grilles tarifaires des SGI ({tariffs.length})</h2>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Courtage publié par chaque SGI (document officiel, source obligatoire). Il sert à pré-remplir les frais des clients de la SGI, qui peuvent
            toujours enregistrer leur propre tarif. Les commissions BRVM (0,2 %) et DC/BR (0,1 %) s&apos;ajoutent automatiquement sauf mention contraire.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
          <Plus /> Ajouter une grille
        </Button>
      </div>
      {tariffs.length ? (
        <ul className="divide-y text-sm">
          {tariffs.map((t) => (
            <li key={t.marketActorId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="font-medium">
                  {brokerShortName(t.name)}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {t.sourceKind === "decision_amf" ? "décision AMF-UMOA" : t.sourceKind === "releve" ? "relevé" : "saisie"}
                    {t.lineCount ? ` · ${t.lineCount} lignes` : ""}
                    {t.isMax ? " · taux maximum" : ""}
                    {t.exclTax ? " · HT" : ""}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Courtage {t.schedule.buyPct === t.schedule.sellPct ? pct(t.schedule.buyPct) : `${pct(t.schedule.buyPct)} à l'achat, ${pct(t.schedule.sellPct)} à la vente`}
                  {t.schedule.minCommission ? `, minimum ${t.schedule.minCommission.toLocaleString("fr-FR")} FCFA` : ""}
                  {t.schedule.taxPct ? `, taxe ${pct(t.schedule.taxPct)}` : ""}
                  {t.schedule.marketFeesIncluded ? ", commissions BRVM et DC/BR incluses" : " + BRVM et DC/BR"} ·{" "}
                  {t.sourceUrl ? (
                    <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {t.sourceLabel}
                    </a>
                  ) : (
                    t.sourceLabel
                  )}
                  {t.effectiveDate ? ` (${formatDate(t.effectiveDate)})` : ""}
                </p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing(t)} aria-label={`Modifier la grille de ${brokerShortName(t.name)}`}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => remove(t)} disabled={deleting} aria-label={`Supprimer la grille de ${brokerShortName(t.name)}`}>
                  {deleting && deletingId === t.marketActorId ? <Loader2 className="animate-spin" /> : <Trash2 />}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune grille enregistrée.</p>
      )}
      {editing && (
        <TariffDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          variant="admin"
          brokers={brokers}
          initialActorId={editing === "new" ? null : editing.marketActorId}
          initialSchedule={editing === "new" ? null : editing.schedule}
          initialSource={
            editing === "new"
              ? undefined
              : { label: editing.sourceLabel, url: editing.sourceUrl, date: editing.effectiveDate, note: editing.note, isMax: editing.isMax, exclTax: editing.exclTax }
          }
          aiAvailable={aiAvailable}
          importsLeft={30}
          onSaved={() => router.refresh()}
        />
      )}
    </section>
  );
}
