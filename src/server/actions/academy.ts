"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionResult } from "./types";

const lessonSchema = z.object({ lessonId: z.uuid(), completed: z.boolean() });

/**
 * Marque une leçon comme terminée (ou non). La RLS n'autorise l'ajout que pour
 * une leçon lisible par l'utilisateur : impossible de « terminer » une leçon Premium sans accès.
 */
export async function setLessonCompletedAction(input: z.input<typeof lessonSchema>): Promise<ActionResult<{ completed: boolean }>> {
  const parsed = lessonSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Leçon invalide." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };

  const { lessonId, completed } = parsed.data;
  if (completed) {
    const { error } = await supabase
      .from("learning_progress")
      .upsert({ user_id: user.id, lesson_id: lessonId }, { onConflict: "user_id,lesson_id", ignoreDuplicates: true });
    if (error) return { ok: false, error: "Cette leçon n'est pas accessible avec votre formule." };
  } else {
    const { error } = await supabase.from("learning_progress").delete().eq("lesson_id", lessonId).eq("user_id", user.id);
    if (error) return { ok: false, error: "Impossible de mettre à jour votre progression." };
  }
  revalidatePath("/academie", "layout");
  revalidatePath("/tableau-de-bord");
  return { ok: true, data: { completed } };
}

const quizSchema = z.object({
  quizId: z.uuid(),
  answers: z.record(z.uuid(), z.number().int().min(0).max(5)),
});

export interface QuizResult {
  score: number;
  total: number;
  passed: boolean;
  passScore: number;
  details: { questionId: string; answer: number | null; correctIndex: number; correct: boolean; explanation: string }[];
}

/** Soumet un quiz : la correction est faite exclusivement en base (les réponses ne quittent jamais le serveur avant). */
export async function submitQuizAction(input: z.input<typeof quizSchema>): Promise<ActionResult<QuizResult>> {
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Réponses invalides." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
  if (!rateLimit(`quiz:${user.id}`, 20, 60 * 60 * 1000).ok) {
    return { ok: false, error: "Trop de tentatives en peu de temps. Réessayez dans un moment." };
  }

  const { data, error } = await supabase.rpc("submit_quiz_attempt", {
    p_quiz_id: parsed.data.quizId,
    p_answers: parsed.data.answers,
  });
  if (error || !data) {
    const msg = error?.code === "42501" ? "Ce quiz fait partie d'un cours Premium." : "Impossible d'enregistrer votre tentative.";
    return { ok: false, error: msg };
  }
  const r = data as {
    score: number;
    total: number;
    passed: boolean;
    pass_score: number;
    details: { question_id: string; answer: number | null; correct_index: number; correct: boolean | null; explanation: string }[];
  };
  revalidatePath("/academie", "layout");
  return {
    ok: true,
    data: {
      score: r.score,
      total: r.total,
      passed: r.passed,
      passScore: r.pass_score,
      details: r.details.map((d) => ({
        questionId: d.question_id,
        answer: d.answer,
        correctIndex: d.correct_index,
        correct: Boolean(d.correct),
        explanation: d.explanation,
      })),
    },
  };
}
