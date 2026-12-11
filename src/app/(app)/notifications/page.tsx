import type { Metadata } from "next";
import { Bell } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { NotificationList, type NotificationItem } from "@/components/notifications/notification-list";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Impossible de charger les notifications.");

  const items: NotificationItem[] = (data ?? []).map((n) => ({
    id: n.id,
    kind: n.kind as NotificationItem["kind"],
    title: n.title,
    body: n.body,
    link: n.link,
    readAt: n.read_at,
    createdAt: n.created_at,
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Notifications"
        description="Alertes dividendes, citation du jour, nouveautés de l'Académie et actualités."
        actions={
          <Link href="/profil#notifications" className={buttonVariants({ variant: "outline" })}>
            Gérer mes préférences
          </Link>
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="Aucune notification" description="Vous serez prévenu ici des dividendes à venir sur vos titres et des nouveaux contenus." />
      ) : (
        <NotificationList items={items} />
      )}
    </div>
  );
}
