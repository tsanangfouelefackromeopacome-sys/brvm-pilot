import type { Metadata } from "next";
import Link from "next/link";
import { CourseEditorDialog } from "@/components/admin/academy-editors";
import { ConfirmActionButton } from "@/components/common/confirm-action-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ACADEMY_CATEGORY_LABEL, LEVEL_LABEL } from "@/lib/content/constants";
import { createClient } from "@/lib/supabase/server";
import { deleteCourseAction, setCoursePublishedAction } from "@/server/actions/admin/academy";

export const metadata: Metadata = { title: "Académie · Administration" };

export default async function AdminAcademyPage() {
  const supabase = await createClient();
  const { data: courses } = await supabase
    .from("courses")
    .select("id, title, slug, category, level, summary, is_premium, is_published, position, lessons(count), quizzes(count)")
    .order("position")
    .order("title");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {courses?.length ?? 0} cours. Un cours non publié reste invisible pour les membres ; un cours Premium n&apos;ouvre ses leçons qu&apos;aux comptes ayant un accès Premium.
        </p>
        <CourseEditorDialog />
      </div>

      {courses?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {courses.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className={c.is_published ? "border-positive/40 text-positive" : "text-muted-foreground"}>
                    {c.is_published ? "Publié" : "Brouillon"}
                  </Badge>
                  {c.is_premium && (
                    <Badge variant="outline" className="border-gold/40 text-gold-text">
                      Premium
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {ACADEMY_CATEGORY_LABEL[c.category]} · {LEVEL_LABEL[c.level]} · {c.lessons[0]?.count ?? 0} leçon(s) · {c.quizzes[0]?.count ?? 0} quiz
                  </span>
                </div>
                <p className="mt-1.5 font-medium">{c.title}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/admin/academie/${c.id}`} className={buttonVariants({ size: "sm" })}>
                  Leçons et quiz
                </Link>
                <CourseEditorDialog course={c} />
                <ConfirmActionButton action={setCoursePublishedAction.bind(null, c.id, !c.is_published)} label={c.is_published ? "Retirer" : "Publier"} />
                <ConfirmActionButton
                  action={deleteCourseAction.bind(null, c.id)}
                  label="Supprimer"
                  destructive
                  confirmTitle="Supprimer ce cours ?"
                  confirmText={`« ${c.title} », ses leçons, ses quiz et la progression des membres seront définitivement supprimés. Pour le masquer seulement, utilisez « Retirer ».`}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun cours pour le moment.</p>
      )}
    </div>
  );
}
