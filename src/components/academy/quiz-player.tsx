"use client";

import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { submitQuizAction, type QuizResult } from "@/server/actions/academy";

interface Question {
  id: string;
  question: string;
  options: string[];
}

/**
 * Lecteur de quiz : les bonnes réponses ne sont jamais envoyées au navigateur
 * avant la soumission — la correction est calculée en base (submit_quiz_attempt).
 */
export function QuizPlayer({ quizId, questions, passScore, backHref }: { quizId: string; questions: Question[]; passScore: number; backHref: string }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [pending, startTransition] = useTransition();
  const answered = Object.keys(answers).length;

  const submit = () =>
    startTransition(async () => {
      const res = await submitQuizAction({ quizId, answers });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setResult(res.data!);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

  const reset = () => {
    setAnswers({});
    setResult(null);
  };

  const detail = (id: string) => result?.details.find((d) => d.questionId === id);

  return (
    <div className="space-y-5">
      {result && (
        <div
          role="status"
          className={cn(
            "rounded-xl border p-5",
            result.passed ? "border-positive/40 bg-positive-soft" : "border-negative/40 bg-negative-soft",
          )}
        >
          <p className="text-sm font-medium">{result.passed ? "Quiz réussi !" : "Quiz non validé"}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            {result.score}/{result.total}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Seuil de réussite : {result.passScore} %. Les corrections et explications sont affichées sous chaque question.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={reset}>
              <RotateCcw aria-hidden /> Recommencer
            </Button>
            <Link href={backHref} className={buttonVariants({ size: "sm", variant: "ghost" })}>
              Retour au cours
            </Link>
          </div>
        </div>
      )}

      <ol className="space-y-4">
        {questions.map((q, qi) => {
          const d = detail(q.id);
          return (
            <li key={q.id} className="rounded-xl border bg-card p-4 sm:p-5">
              <fieldset disabled={Boolean(result) || pending}>
                <legend className="text-sm font-semibold">
                  <span className="mr-1.5 text-gold-text tabular-nums">{qi + 1}.</span>
                  {q.question}
                </legend>
                <div className="mt-3 grid gap-2">
                  {q.options.map((opt, oi) => {
                    const selected = answers[q.id] === oi;
                    const isCorrect = d && d.correctIndex === oi;
                    const isWrongPick = d && selected && !d.correct;
                    return (
                      <label
                        key={oi}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                          selected && !d && "border-gold bg-gold-soft",
                          isCorrect && "border-positive/50 bg-positive-soft",
                          isWrongPick && "border-negative/50 bg-negative-soft",
                          !d && !selected && "hover:bg-muted",
                        )}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={q.id}
                          value={oi}
                          checked={selected}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                        />
                        <span
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded-full border",
                            selected && "border-gold bg-gold",
                          )}
                          aria-hidden
                        />
                        <span className="flex-1">{opt}</span>
                        {isCorrect && <CheckCircle2 className="size-4 text-positive" aria-label="Bonne réponse" />}
                        {isWrongPick && <XCircle className="size-4 text-negative" aria-label="Votre réponse, incorrecte" />}
                      </label>
                    );
                  })}
                </div>
                {d?.explanation && <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{d.explanation}</p>}
              </fieldset>
            </li>
          );
        })}
      </ol>

      {!result && (
        <div className="sticky bottom-20 flex items-center justify-between gap-3 rounded-xl border bg-card/95 p-3 backdrop-blur lg:bottom-4">
          <p className="text-sm text-muted-foreground tabular-nums">
            {answered}/{questions.length} réponse{answered > 1 ? "s" : ""} · seuil {passScore} %
          </p>
          <Button type="button" onClick={submit} disabled={pending || answered < questions.length}>
            {pending ? "Correction…" : "Valider mes réponses"}
          </Button>
        </div>
      )}
    </div>
  );
}
