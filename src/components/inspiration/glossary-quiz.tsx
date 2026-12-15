"use client";

import { Check, RotateCcw, Trophy, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface Term {
  term: string;
  slug: string;
  definition: string;
}
interface Question {
  answer: Term;
  options: Term[];
}

const QUESTION_COUNT = 5;

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildQuiz(terms: Term[]): Question[] {
  return shuffle(terms)
    .slice(0, Math.min(QUESTION_COUNT, terms.length))
    .map((answer) => ({ answer, options: shuffle([answer, ...shuffle(terms.filter((t) => t.slug !== answer.slug)).slice(0, 3)]) }));
}

/** Quiz généré à partir du lexique publié : une définition, quatre termes proposés. */
export function GlossaryQuiz({ terms }: { terms: Term[] }) {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);

  if (terms.length < 4) return <p className="text-sm text-muted-foreground">Le lexique ne contient pas encore assez de termes pour un quiz.</p>;

  const start = () => {
    setQuestions(buildQuiz(terms));
    setIndex(0);
    setPicked(null);
    setScore(0);
  };

  if (!questions) {
    return (
      <div className="rounded-2xl border bg-card p-6 text-center sm:p-10">
        <h2 className="text-xl font-semibold">Quiz du lexique</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          {QUESTION_COUNT} définitions, à chaque fois quatre propositions. Retrouvez le bon terme et consolidez votre vocabulaire de l'investisseur.
        </p>
        <Button size="lg" className="mt-6" onClick={start}>
          Commencer le quiz
        </Button>
      </div>
    );
  }

  const done = index >= questions.length;
  if (done) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="rounded-2xl border bg-card p-6 text-center sm:p-10">
        <Trophy className="mx-auto size-10 text-gold-text" aria-hidden />
        <h2 className="mt-3 text-2xl font-semibold">
          {score} / {questions.length}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {pct === 100 ? "Parfait ! Vous maîtrisez ces notions." : pct >= 60 ? "Bon résultat. Relisez les termes manqués pour progresser." : "Continuez : relisez le lexique puis retentez votre chance."}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button onClick={start}>
            <RotateCcw /> Nouveau quiz
          </Button>
          <Link href="/inspiration/lexique" className="inline-flex h-9 items-center justify-center rounded-lg border px-4 text-sm hover:bg-muted">
            Revoir le lexique
          </Link>
        </div>
      </div>
    );
  }

  const q = questions[index];
  const answered = picked !== null;
  const choose = (slug: string) => {
    if (answered) return;
    setPicked(slug);
    if (slug === q.answer.slug) setScore((s) => s + 1);
  };

  return (
    <div className="rounded-2xl border bg-card p-6 sm:p-8">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Question {index + 1} sur {questions.length}
        </span>
        <span className="tabular">Score : {score}</span>
      </div>
      <Progress value={(index / questions.length) * 100} className="mt-2" aria-label="Progression du quiz" />
      <p className="mt-6 text-xs font-medium tracking-wider text-gold-text uppercase">Quel terme correspond à cette définition ?</p>
      <p className="mt-2 text-lg leading-snug font-medium">{q.answer.definition}</p>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2" role="list">
        {q.options.map((o) => {
          const isAnswer = o.slug === q.answer.slug;
          const isPicked = o.slug === picked;
          return (
            <li key={o.slug}>
              <button
                type="button"
                onClick={() => choose(o.slug)}
                disabled={answered}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-xl border p-3.5 text-left text-sm font-medium transition-colors",
                  !answered && "hover:border-gold/50 hover:bg-muted/40",
                  answered && isAnswer && "border-positive bg-positive-soft",
                  answered && isPicked && !isAnswer && "border-negative bg-negative-soft",
                )}
              >
                {o.term}
                {answered && isAnswer && <Check className="size-4 text-positive" aria-label="Bonne réponse" />}
                {answered && isPicked && !isAnswer && <X className="size-4 text-negative" aria-label="Mauvaise réponse" />}
              </button>
            </li>
          );
        })}
      </ul>
      {answered && (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
          <p className="text-sm">
            {picked === q.answer.slug ? "Bonne réponse !" : `La bonne réponse était « ${q.answer.term} ».`}{" "}
            <Link href={`/inspiration/lexique#${q.answer.slug}`} className="text-gold-text underline underline-offset-2 hover:decoration-2">
              Lire la fiche
            </Link>
          </p>
          <Button
            onClick={() => {
              setIndex((i) => i + 1);
              setPicked(null);
            }}
          >
            {index + 1 < questions.length ? "Question suivante" : "Voir mon score"}
          </Button>
        </div>
      )}
    </div>
  );
}
