import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { PrepareMonthButton, ReportTextEditor } from "@/components/admin/report-admin";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, todayISO } from "@/lib/format";
import { monthLabel, monthlySlug, previousMonth } from "@/lib/market/reports";
import { createClient } from "@/lib/supabase/server";
import { notifyMonthlyReportAction, regenerateReportAction, setReportStatusAction } from "@/server/actions/admin/reports";

export const metadata: Metadata = { title: "Bilans du marché · Administration" };

/**
 * Bilans du marché en image : relecture, correction du texte, masquage, régénération,
 * préparation et envoi du bilan du mois.
 */
export default async function AdminReportsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("market_reports")
    .select("id, kind, slug, period_end, title, summary, provisional, ai_generated, status, edited_by, notified_at, updated_at")
    .order("period_end", { ascending: false })
    .order("kind")
    .limit(80);
  const reports = data ?? [];
  const lastMonth = previousMonth(todayISO());
  const lastMonthReport = reports.find((r) => r.slug === monthlySlug(lastMonth));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold">Fonctionnement</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Chaque soir de séance, le bilan en image est préparé avec la notification ; il est mis à jour avec les chiffres officiels dès l&apos;arrivée du BOC.</li>
          <li>
            Le bilan du mois est préparé automatiquement à partir du 3 du mois suivant, dès que le BOC de la dernière séance est importé (au plus tard le 5), puis envoyé aux
            membres. Son texte est rédigé par l&apos;IA à partir des seuls chiffres et publications officielles, puis contrôlé ; à défaut, un texte type est utilisé.
          </li>
          <li>Un texte corrigé ici n&apos;est plus remplacé par les mises à jour automatiques. « Régénérer » revient au texte automatique.</li>
        </ul>
        {!lastMonthReport && (
          <div className="mt-4">
            <PrepareMonthButton label={`Préparer le bilan de ${monthLabel(lastMonth)}`} />
          </div>
        )}
      </div>

      {reports.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {reports.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{r.kind === "mois" ? "Mois" : "Séance"}</Badge>
                  {r.status === "publie" ? <Badge>Publié</Badge> : <Badge variant="outline">Masqué</Badge>}
                  {r.provisional && <Badge variant="outline">Chiffres provisoires</Badge>}
                  {r.ai_generated && !r.edited_by && <Badge variant="outline">Texte rédigé par l&apos;IA</Badge>}
                  {r.edited_by && <Badge variant="outline">Texte corrigé</Badge>}
                  {r.kind === "mois" && (r.notified_at ? <Badge variant="outline">Envoyé le {formatDateTime(r.notified_at)}</Badge> : <Badge variant="outline">Pas encore envoyé</Badge>)}
                </div>
                <Link href={`/marche/bilans/${r.slug}`} className="inline-flex items-center gap-1 font-medium hover:text-gold-text">
                  {r.title} <ExternalLink className="size-3.5" aria-hidden />
                </Link>
                <p className="line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <ReportTextEditor id={r.id} title={r.title} summary={r.summary} />
                <ConfirmActionButton
                  action={regenerateReportAction.bind(null, r.id)}
                  label="Régénérer"
                  confirmTitle="Régénérer ce bilan ?"
                  confirmText={
                    r.kind === "mois"
                      ? "Les chiffres et le texte sont recalculés (nouvelle rédaction par l'IA). Une correction manuelle serait perdue. Aucune notification n'est envoyée."
                      : "Les chiffres et le texte automatique sont recalculés. Une correction manuelle serait perdue. Aucune notification n'est envoyée."
                  }
                />
                <ConfirmActionButton action={setReportStatusAction.bind(null, r.id, r.status !== "publie")} label={r.status === "publie" ? "Masquer" : "Afficher"} />
                {r.kind === "mois" && !r.notified_at && r.status === "publie" && (
                  <ConfirmActionButton
                    action={notifyMonthlyReportAction.bind(null, r.id)}
                    label="Envoyer aux membres"
                    variant="default"
                    confirmTitle="Envoyer ce bilan aux membres ?"
                    confirmText="Chaque membre qui reçoit le bilan du soir aura une notification (et une notification sur son téléphone s'il l'a autorisée)."
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Aucun bilan pour le moment : le premier sera préparé après la prochaine séance.</p>
      )}
    </div>
  );
}
