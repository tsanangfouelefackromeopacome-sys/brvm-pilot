"use client";

import { ExternalLink, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brokerShortName } from "@/lib/brokers/match";
import { formatDate } from "@/lib/format";
import { applyTariffDecisionAction, ignoreTariffDecisionAction } from "@/server/actions/fees";

export interface AdminTariffDecision {
  url: string;
  title: string;
  publishedOn: string | null;
  status: string;
  note: string | null;
  actorId: string | null;
  proposal: { buyPct: number | null; isMax: boolean; exclTax: boolean; lines: number; decidedOn: string | null } | null;
}

const STATUS: Record<string, { label: string; className: string }> = {
  nouvelle: { label: "Nouvelle", className: "border-gold/40 text-gold-text" },
  a_valider: { label: "À valider", className: "border-gold bg-gold-soft text-gold-text" },
  integree: { label: "Intégrée", className: "border-positive/40 text-positive" },
  ignoree: { label: "Ignorée", className: "text-muted-foreground" },
  echec: { label: "Lecture en échec", className: "border-negative/40 text-negative" },
};

/** Décisions d'homologation des tarifs repérées sur brvm.org (lundi et jeudi) et leur traitement. */
export function TariffDecisionsAdmin({ decisions, brokers, aiAvailable }: { decisions: AdminTariffDecision[]; brokers: { id: string; name: string }[]; aiAvailable: boolean }) {
  const pending = decisions.filter((d) => d.status === "a_valider").length;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby="decisions-tarifs">
      <div>
        <h2 id="decisions-tarifs" className="font-semibold">
          Nouvelles grilles publiées par l&apos;AMF-UMOA {pending > 0 && <Badge className="ml-1 align-middle">{pending} à valider</Badge>}
        </h2>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Le lundi et le jeudi, BRVM PILOT relit les décisions publiées sur brvm.org. Chaque nouvelle homologation des tarifs d&apos;une SGI est lue par
          l&apos;IA{aiAvailable ? "" : " (non configurée pour le moment)"} : la grille est appliquée automatiquement quand tout concorde, sinon elle vous est
          proposée ici.
        </p>
      </div>
      {decisions.length ? (
        <ul className="divide-y text-sm">
          {decisions.map((d) => (
            <DecisionRow key={d.url} d={d} brokers={brokers} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Aucune décision repérée pour le moment.</p>
      )}
    </section>
  );
}

function DecisionRow({ d, brokers }: { d: AdminTariffDecision; brokers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [actorId, setActorId] = useState(d.actorId ?? "");
  const [pending, start] = useTransition();
  const [action, setAction] = useState<"apply" | "ignore" | null>(null);
  const status = STATUS[d.status] ?? STATUS.nouvelle;
  const actorName = brokers.find((b) => b.id === (d.actorId ?? actorId))?.name;
  const canApply = d.status === "a_valider" && d.proposal?.buyPct != null;

  const run = (kind: "apply" | "ignore") => {
    setAction(kind);
    start(async () => {
      const res = kind === "apply" ? await applyTariffDecisionAction(d.url, actorId || undefined) : await ignoreTariffDecisionAction(d.url);
      if (res.ok) {
        toast.success(res.message ?? "Fait.");
        router.refresh();
      } else toast.error(res.error);
      setAction(null);
    });
  };

  return (
    <li className="space-y-1.5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 font-medium">
          {d.title}
          <a href={d.url} target="_blank" rel="noopener noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-xs font-normal text-gold-text hover:underline">
            PDF <ExternalLink className="size-3" aria-hidden />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
        </p>
        <Badge variant="outline" className={status.className}>
          {status.label}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {d.publishedOn ? `Publiée le ${formatDate(d.publishedOn)}` : "Date de publication inconnue"}
        {actorName ? ` · ${brokerShortName(actorName)}` : " · SGI non reconnue"}
        {d.proposal &&
          ` · lu : courtage ${d.proposal.buyPct != null ? `${d.proposal.buyPct.toLocaleString("fr-FR")} %${d.proposal.isMax ? " maximum" : ""}` : "non lu"}${d.proposal.exclTax ? " HT" : ""}, ${d.proposal.lines} lignes${d.proposal.decidedOn ? `, décision du ${formatDate(d.proposal.decidedOn)}` : ""}`}
      </p>
      {d.note && <p className="text-xs">{d.note}</p>}
      {d.status === "integree" && d.actorId && (
        <Link href={`/outils/frais-sgi/${d.actorId}`} className="text-xs font-medium text-gold-text underline underline-offset-2">
          Voir la grille publiée
        </Link>
      )}
      {d.status === "a_valider" && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!d.actorId && (
            <label className="w-64">
              <span className="sr-only">SGI concernée</span>
              <NativeSelect value={actorId} onChange={(e) => setActorId(e.target.value)} className="h-9">
                <option value="">Choisir la SGI…</option>
                {brokers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <Button size="sm" onClick={() => run("apply")} disabled={pending || !canApply || !actorId}>
            {pending && action === "apply" && <Loader2 className="animate-spin" />} Appliquer la grille lue
          </Button>
          <Button size="sm" variant="outline" onClick={() => run("ignore")} disabled={pending}>
            {pending && action === "ignore" && <Loader2 className="animate-spin" />} Ignorer
          </Button>
          {!canApply && <span className="text-xs text-muted-foreground">Taux de courtage non lu : utilisez « Ajouter une grille » ci-dessus.</span>}
        </div>
      )}
    </li>
  );
}
