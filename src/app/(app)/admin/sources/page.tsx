import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, CircleDashed, CircleSlash } from "lucide-react";
import { BocImportButton } from "@/components/admin/boc-import-button";
import { BocUploadForm } from "@/components/admin/boc-upload-form";
import { DividendsSyncButton } from "@/components/admin/dividends-sync-button";
import { NewsSourceDialog, SyncSourceButton } from "@/components/admin/news-source-form";
import { OfficialNewsButton } from "@/components/admin/official-news-button";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Badge } from "@/components/ui/badge";
import { NEWS_CATEGORY_LABEL } from "@/lib/content/constants";
import { formatDateTime } from "@/lib/format";
import { deleteNewsSourceAction, setNewsSourceEnabledAction } from "@/server/actions/admin/news";
import { setOfficialSourceEnabledAction } from "@/server/actions/admin/official-news";
import { getBocImportRuns, getDataSources } from "@/server/queries/news";

export const metadata: Metadata = { title: "Sources de données · Administration" };
/** « Importer le dernier BOC » : brvm.org peut mettre plus d'une minute à envoyer un bulletin. */
export const maxDuration = 300;

const KIND_LABEL: Record<string, string> = { marche: "Marché", actualites: "Actualités", dividendes: "Dividendes" };
const PROVIDER_LABEL: Record<string, string> = {
  demo: "Démonstration",
  saisie_manuelle: "Saisie manuelle",
  api_licenciee: "API officielle / licenciée",
  rss_autorise: "Flux RSS autorisé",
  publication_officielle: "Publication officielle gratuite",
};
const RUN_OUTCOME: Record<string, { label: string; className: string }> = {
  importe: { label: "Importé", className: "text-positive" },
  a_jour: { label: "À jour", className: "text-muted-foreground" },
  en_attente: { label: "En attente", className: "text-muted-foreground" },
  erreur: { label: "Erreur", className: "text-negative" },
  format_inconnu: { label: "Format non reconnu", className: "text-negative" },
  desactive: { label: "Désactivé", className: "text-muted-foreground" },
};
const STATUS: Record<string, { label: string; icon: typeof CheckCircle2; className: string }> = {
  ok: { label: "Opérationnelle", icon: CheckCircle2, className: "text-positive" },
  erreur: { label: "En erreur", icon: AlertTriangle, className: "text-negative" },
  inactif: { label: "Inactive", icon: CircleSlash, className: "text-muted-foreground" },
  non_configure: { label: "Non configurée", icon: CircleDashed, className: "text-muted-foreground" },
};

export default async function AdminSourcesPage() {
  const [sources, runs] = await Promise.all([getDataSources(), getBocImportRuns()]);
  const bocActive = process.env.MARKET_DATA_PROVIDER === "boc";
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl text-sm text-muted-foreground">
          <p>
            État des sources qui alimentent le marché et les actualités. Les cours réels proviennent du Bulletin Officiel de la Cote publié
            gratuitement par la BRVM après chaque séance (variable <code className="text-foreground">MARKET_DATA_PROVIDER=boc</code>, voir
            docs/INTEGRATIONS.md).
          </p>
        </div>
        <NewsSourceDialog />
      </div>

      <section aria-labelledby="boc-titre" className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="max-w-2xl">
            <h2 id="boc-titre" className="font-medium">Bulletin Officiel de la Cote (BOC)</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {bocActive
                ? "Import automatique en semaine à 16 h 20, 19 h 20 et 22 h 20, puis le lendemain à 7 h 40, 11 h 40 et 14 h 40 (heure d'Abidjan). Un bulletin déjà importé n'est jamais retéléchargé ; en cas de format inconnu, rien n'est modifié et vous êtes alerté."
                : "Import désactivé : définissez MARKET_DATA_PROVIDER=boc sur Vercel pour remplacer les cours de démonstration par les cours officiels."}
            </p>
          </div>
          {bocActive && <BocImportButton />}
        </div>
        {bocActive && <BocUploadForm />}
        {runs.length > 0 ? (
          <ul className="divide-y text-sm">
            {runs.map((r) => {
              const o = RUN_OUTCOME[r.outcome] ?? RUN_OUTCOME.erreur;
              return (
                <li key={r.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-3">
                  <span className="shrink-0 text-xs text-muted-foreground sm:w-36">{formatDateTime(r.ran_at)}</span>
                  <span className={`shrink-0 text-xs font-medium sm:w-32 ${o.className}`}>
                    {o.label}
                    {r.trigger === "administrateur" ? " (manuel)" : ""}
                  </span>
                  <span className="min-w-0 break-words text-xs text-muted-foreground">{r.message}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Aucune tentative d&apos;import pour le moment.</p>
        )}
      </section>

      <section aria-labelledby="officiel-titre" className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="max-w-2xl">
          <h2 id="officiel-titre" className="font-medium">Publications officielles (BRVM et AMF-UMOA)</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Collecte automatique chaque heure de 6 h à 21 h (heure d&apos;Abidjan) : communiqués, convocations, avis et actualités de
            brvm.org, annuaire des sociétés cotées, actualités, communiqués, textes réglementaires et acteurs agréés de l&apos;AMF-UMOA. Les
            publications apparaissent directement dans Actualités (titre, date, société, court extrait officiel et lien vers le document
            original) ; vous pouvez en archiver une depuis Administration › Actualités.
          </p>
        </div>
        <OfficialNewsButton />
      </section>

      <section aria-labelledby="dividendes-titre" className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="max-w-2xl">
          <h2 id="dividendes-titre" className="font-medium">Dividendes publiés par la BRVM</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Lecture automatique 12 fois par jour de la page « Paiement de dividendes » de brvm.org (exercice, dates de détachement et de
            paiement, montant, avis officiel). L&apos;historique est repris page par page. Les avis officiels (PDF scannés) sont lus par
            l&apos;IA, les plus récents d&apos;abord, pour préciser le brut, le net et le taux d&apos;IRVM. Les dividendes apparaissent dans
            l&apos;onglet Dividendes et sur la fiche de chaque société ; les détenteurs sont prévenus.
          </p>
        </div>
        <DividendsSyncButton />
      </section>

      <ul className="grid gap-3 lg:grid-cols-2">
        {sources.map((s) => {
          const st = STATUS[s.status] ?? STATUS.inactif;
          const Icon = st.icon;
          const rss = s.provider === "rss_autorise";
          const official = s.code === "brvm_publications" || s.code === "amf_umoa" || s.code === "brvm_dividendes";
          return (
            <li key={s.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{s.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {KIND_LABEL[s.kind]} · {PROVIDER_LABEL[s.provider]}
                    {s.news_category && ` · ${NEWS_CATEGORY_LABEL[s.news_category]}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {s.is_demo && <Badge variant="outline">Démo</Badge>}
                  <Badge variant="outline" className={s.is_enabled ? "border-positive/40 text-positive" : "text-muted-foreground"}>
                    {s.is_enabled ? "Activée" : "Désactivée"}
                  </Badge>
                </div>
              </div>
              <p className={`flex items-center gap-1.5 text-sm ${st.className}`}>
                <Icon className="size-4" aria-hidden /> {st.label}
                <span className="text-xs text-muted-foreground">· Dernière synchronisation : {formatDateTime(s.last_sync_at)}</span>
              </p>
              {s.last_error && <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{s.last_error}</p>}
              {s.url && <p className="truncate text-xs text-muted-foreground">{rss ? "Flux" : "Adresse"} : {s.url}</p>}
              {s.license_note && (
                <p className="text-xs text-muted-foreground">
                  <span className="text-foreground">Conditions :</span> {s.license_note}
                </p>
              )}
              {official && (
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <ConfirmActionButton
                    action={setOfficialSourceEnabledAction.bind(null, s.code, !s.is_enabled)}
                    label={s.is_enabled ? "Suspendre la collecte" : "Reprendre la collecte"}
                  />
                </div>
              )}
              {rss && (
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <SyncSourceButton sourceId={s.id} />
                  <ConfirmActionButton
                    action={setNewsSourceEnabledAction.bind(null, s.id, !s.is_enabled)}
                    label={s.is_enabled ? "Désactiver" : "Activer"}
                  />
                  <ConfirmActionButton
                    action={deleteNewsSourceAction.bind(null, s.id)}
                    label="Supprimer"
                    destructive
                    confirmTitle="Supprimer cette source ?"
                    confirmText="Les articles déjà importés sont conservés ; aucun nouvel article ne sera importé."
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
