"use client";

import { Bell, BellRing, BookOpen, CalendarClock, ChartNoAxesColumn, CheckCheck, Newspaper, Quote, Settings } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markNotificationReadAction } from "@/server/actions/notifications";

export interface NotificationItem {
  id: string;
  kind: "citation_du_jour" | "dividende" | "academie" | "actualite" | "systeme" | "bilan_seance" | "alerte_cours";
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const ICONS = {
  citation_du_jour: Quote,
  dividende: CalendarClock,
  academie: BookOpen,
  actualite: Newspaper,
  systeme: Settings,
  bilan_seance: ChartNoAxesColumn,
  alerte_cours: BellRing,
} as const;

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(items, (state, id: string) =>
    state.map((n) => (id === "toutes" || n.id === id ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)),
  );
  const unread = optimistic.filter((n) => !n.readAt).length;

  const markRead = (id: string) =>
    startTransition(async () => {
      setOptimistic(id);
      const res = await markNotificationReadAction(id);
      if (!res.ok) toast.error(res.error);
    });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {unread > 0 ? `${unread} notification(s) non lue(s)` : "Tout est lu."}
        </p>
        <Button variant="outline" size="sm" disabled={unread === 0 || pending} onClick={() => markRead("toutes")}>
          <CheckCheck /> Tout marquer comme lu
        </Button>
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {optimistic.map((n) => {
          const Icon = ICONS[n.kind] ?? Bell;
          const isUnread = !n.readAt;
          return (
            <li key={n.id} className={cn("flex gap-3 p-4", isUnread && "bg-gold-soft/40")}>
              <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border", isUnread && "border-gold/50")}>
                <Icon className={cn("size-4", isUnread ? "text-gold-text" : "text-muted-foreground")} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className={cn("text-sm", isUnread ? "font-semibold" : "font-medium")}>{n.title}</p>
                  <time className="text-xs text-muted-foreground" dateTime={n.createdAt}>
                    {formatDateTime(n.createdAt)}
                  </time>
                </div>
                {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                <div className="mt-2 flex flex-wrap gap-3">
                  {n.link &&
                    (n.link.startsWith("/videos/") ? (
                      // Redirection vers la vidéo sur la plateforme : nouvel onglet, sans navigation interne
                      <a href={n.link} target="_blank" rel="noopener noreferrer" onClick={() => isUnread && markRead(n.id)} className="text-xs font-medium text-gold-text hover:underline">
                        Voir la vidéo
                      </a>
                    ) : (
                      <Link href={n.link} onClick={() => isUnread && markRead(n.id)} className="text-xs font-medium text-gold-text hover:underline">
                        Ouvrir
                      </Link>
                    ))}
                  {isUnread && (
                    <button type="button" onClick={() => markRead(n.id)} className="text-xs text-muted-foreground hover:text-foreground">
                      Marquer comme lu
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
