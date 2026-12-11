import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CONTACT_SUBJECT_LABEL } from "@/lib/validation/contact";
import { deleteContactMessageAction, setContactStatusAction } from "@/server/actions/admin/contact";

export const metadata: Metadata = { title: "Messages · Administration" };

const PAGE_SIZE = 20;
const STATUS_LABEL: Record<string, string> = { nouveau: "À traiter", traite: "Traité", archive: "Archivé" };

export default async function AdminMessagesPage({ searchParams }: { searchParams: Promise<{ statut?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = sp.statut && STATUS_LABEL[sp.statut] ? sp.statut : sp.statut === "tous" ? null : "nouveau";
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const supabase = await createClient();
  let q = supabase
    .from("contact_messages")
    .select("id, name, email, subject, message, status, created_at, handled_at, user_id", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) q = q.eq("status", status as "nouveau" | "traite" | "archive");
  const { data: messages, count } = await q;
  const total = count ?? 0;
  const href = (p: number) => `/admin/messages?statut=${status ?? "tous"}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="space-y-4">
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          Statut
          <NativeSelect name="statut" defaultValue={status ?? "tous"} className="w-40">
            <option value="nouveau">À traiter</option>
            <option value="traite">Traités</option>
            <option value="archive">Archivés</option>
            <option value="tous">Tous</option>
          </NativeSelect>
        </label>
        <Button type="submit" variant="outline" className="h-10">
          Filtrer
        </Button>
      </form>

      <p className="text-xs text-muted-foreground">
        {total} message{total > 1 ? "s" : ""}
      </p>

      {messages?.length ? (
        <ul className="space-y-3">
          {messages.map((m) => (
            <li key={m.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Badge variant="outline" className={m.status === "nouveau" ? "border-gold/40 text-gold-text" : undefined}>
                  {STATUS_LABEL[m.status]}
                </Badge>
                <span>{CONTACT_SUBJECT_LABEL[m.subject]}</span>
                <span aria-hidden>·</span>
                <time dateTime={m.created_at}>{formatDateTime(m.created_at)}</time>
                {m.user_id && <Badge variant="outline">Membre</Badge>}
              </div>
              <p className="mt-2 text-sm font-medium">
                {m.name} <span className="font-normal text-muted-foreground">&lt;{m.email}&gt;</span>
              </p>
              <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{m.message}</p>
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                <a
                  href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re : ${CONTACT_SUBJECT_LABEL[m.subject]} — BRVM PILOT`)}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium hover:bg-muted"
                >
                  <Mail className="size-3.5" aria-hidden /> Répondre
                </a>
                {m.status !== "traite" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "traite")} label="Marquer traité" />}
                {m.status !== "archive" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "archive")} label="Archiver" />}
                {m.status !== "nouveau" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "nouveau")} label="Remettre à traiter" />}
                <ConfirmActionButton
                  action={deleteContactMessageAction.bind(null, m.id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer ce message ?"
                  confirmText="Le message et les coordonnées associées seront définitivement supprimés."
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun message dans cette liste.</p>
      )}

      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
    </div>
  );
}
