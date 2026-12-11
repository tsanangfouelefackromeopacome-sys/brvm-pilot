import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { GlossaryEditorDialog } from "@/components/admin/glossary-editor";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { deleteGlossaryTermAction } from "@/server/actions/admin/cms";

export const metadata: Metadata = { title: "Lexique · Administration" };

export default async function AdminGlossaryPage() {
  const supabase = await createClient();
  const { data: terms } = await supabase
    .from("glossary_terms")
    .select("id, term, slug, simple_definition, detailed_explanation, example, brvm_application, related_terms, show_ebook_promo, is_published")
    .order("term");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {terms?.length ?? 0} terme{(terms?.length ?? 0) > 1 ? "s" : ""} dans le lexique.
        </p>
        <GlossaryEditorDialog />
      </div>
      {terms?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {terms.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{t.term}</span>
                  <Badge variant="outline" className={t.is_published ? "border-positive/40 text-positive" : ""}>
                    {t.is_published ? "Publié" : "Masqué"}
                  </Badge>
                  {t.show_ebook_promo && <Badge variant="outline">Promo ebook</Badge>}
                </div>
                <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{t.simple_definition}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {t.is_published && (
                  <Link href={`/lexique/${t.slug}`} className="px-2 text-xs text-gold-text hover:underline">
                    Voir la page
                  </Link>
                )}
                <GlossaryEditorDialog term={t} />
                <ConfirmActionButton action={deleteGlossaryTermAction.bind(null, t.id)} label="Supprimer" destructive confirmTitle={`Supprimer « ${t.term} » ?`} confirmText="Le terme et sa page publique seront supprimés." />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Le lexique est vide.</p>
      )}
    </div>
  );
}
