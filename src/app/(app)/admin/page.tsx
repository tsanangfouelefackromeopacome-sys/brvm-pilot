import { adminActionLabel } from "@/lib/admin-log";
import type { Metadata } from "next";
import { ArrowRight, Users } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { formatDateTime, formatFCFA, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { BACKUP_SETUP_HINT, backupStatus } from "@/lib/backups";

export const metadata: Metadata = { title: "Administration" };

type Stats = Record<string, number>;

export default async function AdminHomePage() {
  const supabase = await createClient();
  const [{ data: raw, error }, logs, reviews, brokenLinks, lastBackup] = await Promise.all([
    supabase.rpc("admin_stats"),
    supabase.from("admin_logs").select("id, action, entity_type, created_at, profiles(email)").order("created_at", { ascending: false }).limit(8),
    supabase.from("actor_reviews").select("actor_id", { count: "exact", head: true }).eq("status", "en_attente").not("comment", "is", null),
    supabase.from("market_actors").select("id", { count: "exact", head: true }).eq("is_active", true).eq("website_check_status", "erreur"),
    supabase.from("backup_runs").select("ran_at, size_bytes").order("ran_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const backup = backupStatus(lastBackup.data ?? null);
  const s: Stats = { ...((raw ?? {}) as Stats), avis_a_relire: reviews.count ?? 0, liens_acteurs_en_panne: brokenLinks.count ?? 0 };
  const n = (k: string) => formatNumber(Number(s[k] ?? 0));

  const todo = [
    { key: "demandes_abonnement", label: "Demandes d'abonnement à vérifier", href: "/admin/paiements" },
    { key: "messages_contact", label: "Messages de contact à traiter", href: "/admin/messages" },
    { key: "avis_a_relire", label: "Avis sur les acteurs agréés à relire", href: "/admin/avis" },
    { key: "liens_acteurs_en_panne", label: "Sites d'acteurs agréés en panne", href: "/admin/acteurs?statut=panne" },
    { key: "actualites_brouillons", label: "Actualités en brouillon", href: "/admin/actualites?statut=brouillon" },
    { key: "suggestions_ia", label: "Suggestions IA à relire", href: "/admin/inspiration?ia=1" },
    { key: "sources_en_erreur", label: "Sources de données en erreur", href: "/admin/sources" },
  ];

  return (
    <div className="space-y-6">
      {error && <p className="rounded-xl border border-negative/40 p-4 text-sm text-negative">Statistiques indisponibles pour le moment.</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Comptes" value={n("inscriptions_total")} sub={`+${n("inscriptions_30j")} sur 30 jours`} icon={Users} />
        <StatCard label="Actifs sur 30 jours" value={n("utilisateurs_actifs_30j")} hint="Comptes connectés au moins une fois ces 30 derniers jours." />
        <StatCard label="Abonnements actifs" value={n("abonnes_actifs")} sub={`${n("utilisateurs_premium")} Premium attribué(s)`} tone="gold" />
        <StatCard
          label="Paiements confirmés"
          value={formatFCFA(Number(s.revenus_confirmes_fcfa ?? 0))}
          hint="Somme des paiements vérifiés par l'administration. Les ventes réalisées sur la boutique externe n'apparaissent pas ici."
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="À traiter">
          <ul className="divide-y">
            {todo.map((t) => {
              const count = Number(s[t.key] ?? 0);
              return (
                <li key={t.key}>
                  <Link href={t.href} className="group flex items-center justify-between gap-3 py-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    <span className={cn(count ? "text-foreground" : "text-muted-foreground")}>{t.label}</span>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "tabular inline-flex min-w-7 justify-center rounded-full px-2 py-0.5 text-xs font-medium",
                          count ? "bg-gold-soft text-gold-text" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {count}
                      </span>
                      <ArrowRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>

        <SectionCard title="Engagement (30 jours)">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[
              ["Questions à l'assistant", "questions_ia_30j"],
              ["Leçons terminées", "lecons_terminees_30j"],
              ["Partages de contenus", "partages_30j"],
              ["Clics vers l'ebook", "clics_ebook_30j"],
              ["Clics vers l'accompagnement", "clics_accompagnement_30j"],
              ["Demandes d'abonnement envoyées", "clics_abonnement_30j"],
              ["Transactions saisies (total)", "transactions_enregistrees"],
              ["Conversations IA (total)", "conversations_ia"],
            ].map(([label, key]) => (
              <div key={key}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="tabular font-medium">{n(key)}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      </div>

      <SectionCard title="Sauvegarde de la base" description="Copie chiffrée de toute la base, chaque nuit, conservée 60 jours dans GitHub.">
        {backup.statut === "absente" ? (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Aucune sauvegarde reçue pour le moment.</span> {BACKUP_SETUP_HINT}
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                backup.statut === "ok" ? "border border-positive/40 text-positive" : "border border-negative/40 text-negative",
              )}
            >
              {backup.statut === "ok" ? "À jour" : "En retard"}
            </span>
            <span>
              Dernière sauvegarde : {formatDateTime(backup.derniere)} · {formatNumber(Math.max(1, Math.round(backup.taille / 1024)))} Ko
            </span>
          </p>
        )}
      </SectionCard>

      <SectionCard
        title="Dernières opérations"
        description="Journal d'audit en ajout seul."
        action={
          <Link href="/admin/journal" className="text-xs font-medium text-gold-text hover:underline">
            Tout le journal
          </Link>
        }
      >
        {logs.data?.length ? (
          <ul className="divide-y text-sm">
            {logs.data.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {adminActionLabel(l.action)} <span className="text-muted-foreground">· {l.profiles?.email ?? "—"}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune opération enregistrée pour le moment.</p>
        )}
      </SectionCard>
    </div>
  );
}
