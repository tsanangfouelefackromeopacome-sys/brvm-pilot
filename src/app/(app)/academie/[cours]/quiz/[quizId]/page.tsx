import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PremiumUpsell } from "@/components/academy/premium-upsell";
import { QuizPlayer } from "@/components/academy/quiz-player";
import { PageHeader } from "@/components/common/page-header";
import { requireUser } from "@/lib/auth/session";
import { getCourseBySlug, getQuizForPlay } from "@/server/queries/academy";

export const metadata: Metadata = { title: "Quiz · Académie" };

const SLUG = /^[a-z0-9-]{2,80}$/;

export default async function QuizPage({ params }: { params: Promise<{ cours: string; quizId: string }> }) {
  await requireUser();
  const { cours, quizId } = await params;
  if (!SLUG.test(cours) || !z.uuid().safeParse(quizId).success) notFound();
  const [course, data] = await Promise.all([getCourseBySlug(cours), getQuizForPlay(quizId)]);
  if (!course || !data || data.quiz.course_id !== course.course.id) notFound();
  const locked = course.outline.some((l) => l.locked);
  const backHref = `/academie/${course.course.slug}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link data-back-link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> {course.course.title}
      </Link>
      <PageHeader eyebrow="Quiz" title={data.quiz.title} description={data.quiz.description || "Vérifiez ce que vous avez retenu. La correction s'affiche après validation."} />
      {locked ? (
        <PremiumUpsell title="Ce quiz fait partie d'un cours Premium" />
      ) : data.questions.length ? (
        <QuizPlayer quizId={data.quiz.id} questions={data.questions} passScore={data.quiz.pass_score} backHref={backHref} />
      ) : (
        <p className="text-sm text-muted-foreground">Ce quiz ne contient pas encore de questions.</p>
      )}
    </div>
  );
}
