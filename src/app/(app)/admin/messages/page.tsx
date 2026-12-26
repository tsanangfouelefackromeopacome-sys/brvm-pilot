import type { Metadata } from "next";
import { ContactReply } from "@/components/admin/contact-reply";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DEFAULT_SIGNATURE, emailAddressOf, type ReplySignature } from "@/lib/contact/reply";
import { getAiProvider } from "@/lib/ai/provider";
import { supportEmailSettings } from "@/lib/email";
import { formatDateTime } from "@/lib/format";
import { emailSiteUrl } from "@/lib/site";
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
    .select("id, name, email, subject, message, status, created_at, handled_at, user_id, ai_suggestion", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) q = q.eq("status", status as "nouveau" | "traite" | "archive");
  const { data: messages, count } = await q;
  const total = count ?? 0;
  const ids = (messages ?? []).map((m) => m.id);
  const { data: replies } = ids.length
    ? await supabase.from("contact_replies").select("id, message_id, subject, body, from_email, created_at").in("message_id", ids).order("created_at")
    : { data: [] };
  const repliesOf = (id: string) => (replies ?? []).filter((r) => r.message_id === id);
  const settings = supportEmailSettings();
  const sender = { from: emailAddressOf(settings.from), replyTo: settings.replyTo, ready: settings.ready };
  const brand = { siteUrl: emailSiteUrl(), contactEmail: settings.replyTo };
  const signature = await lastSignature(supabase);
  const aiReady = getAiProvider() !== null;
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
          {messages.map((m) => {
            const sent = repliesOf(m.id);
            return (
            <li key={m.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Badge variant="outline" className={m.status === "nouveau" ? "border-gold/40 text-gold-text" : undefined}>
                  {STATUS_LABEL[m.status]}
                </Badge>
                <span>{CONTACT_SUBJECT_LABEL[m.subject]}</span>
                <span aria-hidden>·</span>
                <time dateTime={m.created_at}>{formatDateTime(m.created_at)}</time>
                {m.user_id && <Badge variant="outline">Membre</Badge>}
                {sent.length > 0 && (
                  <Badge variant="outline" className="border-positive/40 text-positive">
                    {sent.length > 1 ? `${sent.length} réponses envoyées` : "Réponse envoyée"}
                  </Badge>
                )}
              </div>
              <p className="mt-2 text-sm font-medium">
                {m.name} <span className="font-normal text-muted-foreground">&lt;{m.email}&gt;</span>
              </p>
              <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{m.message}</p>
              {sent.length > 0 && (
                <ul className="mt-3 space-y-2" aria-label="Réponses envoyées">
                  {sent.map((r) => (
                    <li key={r.id}>
                      <details className="rounded-lg border-l-2 border-gold/60 bg-muted/40 px-3 py-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Réponse envoyée</span> · <time dateTime={r.created_at}>{formatDateTime(r.created_at)}</time> · depuis {r.from_email}
                        </summary>
                        <p className="mt-2 text-xs text-muted-foreground">Objet : {r.subject}</p>
                        <p className="mt-1 text-sm whitespace-pre-line break-words">{r.body}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              <ContactReply
                message={{ id: m.id, name: m.name, email: m.email }}
                subjectLabel={CONTACT_SUBJECT_LABEL[m.subject] ?? "Votre message"}
                alreadyHandled={m.status === "traite"}
                sender={sender}
                brand={brand}
                signature={signature}
                original={{ dateLabel: formatDateTime(m.created_at), message: m.message }}
                ai={{ suggestion: m.ai_suggestion, ready: aiReady }}
              >
                {m.status !== "traite" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "traite")} label="Marquer traité" />}
                {m.status !== "archive" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "archive")} label="Archiver" />}
                {m.status !== "nouveau" && <ConfirmActionButton action={setContactStatusAction.bind(null, m.id, "nouveau")} label="Remettre à traiter" />}
                <ConfirmActionButton
                  action={deleteContactMessageAction.bind(null, m.id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer ce message ?"
                  confirmText="Le message, les réponses envoyées et les coordonnées associées seront définitivement supprimés."
                />
              </ContactReply>
            </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun message dans cette liste.</p>
      )}

      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
    </div>
  );
}

/** Signature de la dernière réponse envoyée par l'administrateur connecté (sinon, la signature par défaut). */
async function lastSignature(supabase: Awaited<ReturnType<typeof createClient>>): Promise<ReplySignature> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return DEFAULT_SIGNATURE;
  const { data } = await supabase
    .from("contact_replies")
    .select("signature")
    .eq("admin_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const sig = (data?.signature ?? {}) as Partial<Record<keyof ReplySignature, unknown>>;
  if (typeof sig.name !== "string" || sig.name.trim().length < 2) return DEFAULT_SIGNATURE;
  return {
    name: sig.name,
    title: typeof sig.title === "string" ? sig.title : "",
    phone: typeof sig.phone === "string" ? sig.phone : "",
  };
}
