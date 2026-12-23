import type { Metadata } from "next";
import { BroadcastForm } from "@/components/admin/broadcast-form";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { SectionCard } from "@/components/common/section-card";
import { DemoBadge } from "@/components/common/demo-notice";
import { formatDate, formatDateTime, formatFCFA, todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { notifyDividendHoldersAction } from "@/server/actions/admin/users";

export const metadata: Metadata = { title: "Notifications · Administration" };

function daysAgoISO(days: number) {
  const d = new Date(`${todayISO()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export default async function AdminNotificationsPage() {
  const supabase = await createClient();
  const [{ data: dividends }, { data: logs }] = await Promise.all([
    supabase
      .from("dividends")
      .select("id, fiscal_year, amount_per_share, net_amount_per_share, ex_date, payment_date, status, source_type, securities(symbol, companies(name))")
      .gte("payment_date", daysAgoISO(30))
      .order("payment_date", { ascending: true })
      .limit(30),
    supabase
      .from("admin_logs")
      .select("id, action, details, created_at")
      .in("action", ["diffusion_notification", "alerte_dividende"])
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <SectionCard title="Diffuser une notification" description="Visible dans la cloche de notifications des comptes destinataires (hors comptes suspendus).">
        <BroadcastForm />
      </SectionCard>

      <div className="space-y-6">
        <SectionCard
          title="Alertes dividendes"
          description="Notifie les membres qui détiennent le titre et ont activé les alertes dividendes. Les détails de leurs portefeuilles ne sont jamais affichés."
        >
          {dividends?.length ? (
            <ul className="-mr-2 max-h-[32rem] divide-y overflow-y-auto pr-2" aria-label="Dividendes récents et à venir">
              {dividends.map((d) => (
                <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {d.securities?.symbol} · {formatFCFA(d.net_amount_per_share ?? d.amount_per_share, { decimals: 2 })} {d.net_amount_per_share !== null ? "net" : "brut"} / action
                      {d.source_type === "demo" && <DemoBadge />}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.securities?.companies?.name} · Exercice {d.fiscal_year} · Détachement {formatDate(d.ex_date)} · Paiement {formatDate(d.payment_date)}
                    </p>
                  </div>
                  <ConfirmActionButton
                    action={notifyDividendHoldersAction.bind(null, d.id)}
                    label="Alerter les détenteurs"
                    confirmTitle={`Alerter les détenteurs de ${d.securities?.symbol ?? "ce titre"} ?`}
                    confirmText={
                      d.source_type === "demo"
                        ? "Ce dividende est une donnée de démonstration : la notification le précisera."
                        : "Chaque détenteur recevra une notification avec le montant et la date de paiement."
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun dividende récent ou à venir.</p>
          )}
        </SectionCard>

        <SectionCard title="Derniers envois">
          {logs?.length ? (
            <ul className="divide-y text-sm">
              {logs.map((l) => {
                const details = (l.details ?? {}) as { titre?: string; destinataires?: number };
                return (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate">
                      {l.action === "alerte_dividende" ? "Alerte dividende" : (details.titre ?? "Notification")}
                      <span className="text-muted-foreground"> · {details.destinataires ?? 0} destinataire(s)</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucun envoi pour le moment.</p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
