import { adminActionLabel } from "@/lib/admin-log";
import type { Metadata } from "next";
import { Pagination } from "@/components/common/pagination";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Journal · Administration" };

const PAGE_SIZE = 50;
const ENTITY_LABEL: Record<string, string> = {
  profil: "Comptes",
  inspiration_post: "Publications",
  quote: "Citations",
  glossary_term: "Lexique",
  news_article: "Actualités",
  data_source: "Sources",
  subscription: "Abonnements",
  subscription_plan: "Formules",
  notification: "Notifications",
  dividende: "Dividendes",
  contact_message: "Messages",
  course: "Cours",
  lesson: "Leçons",
  quiz_question: "Quiz",
  ebook_product: "Ebook",
};

function detailsText(details: unknown) {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replaceAll("_", " ")} : ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ")
    .slice(0, 300);
}

export default async function AdminJournalPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const sp = await searchParams;
  const type = sp.type && ENTITY_LABEL[sp.type] ? sp.type : undefined;
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const supabase = await createClient();
  let q = supabase
    .from("admin_logs")
    .select("id, action, entity_type, entity_id, details, created_at, profiles(email)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (type) q = q.eq("entity_type", type);
  const { data: logs, count } = await q;
  const total = count ?? 0;
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (type) u.set("type", type);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return `/admin/journal${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            Domaine
            <NativeSelect name="type" defaultValue={type ?? ""} className="w-48">
              <option value="">Tous</option>
              {Object.entries(ENTITY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            Filtrer
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">Journal en ajout seul : aucune entrée ne peut être modifiée ni supprimée.</p>
      </div>

      {logs?.length ? (
        <div className="relative overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Administrateur</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Détails</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-4 py-2.5 text-xs whitespace-nowrap text-muted-foreground tabular">{formatDateTime(l.created_at)}</td>
                  <td className="px-4 py-2.5 text-xs">{l.profiles?.email ?? "Compte supprimé"}</td>
                  <td className="px-4 py-2.5">
                    {adminActionLabel(l.action)}
                    <span className="block text-xs text-muted-foreground">{ENTITY_LABEL[l.entity_type] ?? l.entity_type}</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">{detailsText(l.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucune opération enregistrée.</p>
      )}

      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PAGE_SIZE))} href={href} />
    </div>
  );
}
