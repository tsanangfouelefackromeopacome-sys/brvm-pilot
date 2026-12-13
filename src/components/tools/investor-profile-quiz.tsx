"use client";

import { ArrowRight, RotateCcw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { Button } from "@/components/ui/button";
import { evaluateProfile, PROFILE_BLOCKS, PROFILE_QUESTIONS, PROFILES, type Answers, type ProfileKey } from "@/lib/tools/investor-profile";
import { cn } from "@/lib/utils";

const PROFILE_ORDER: ProfileKey[] = ["prudent", "equilibre", "dynamique"];

export function InvestorProfileQuiz({ courseTitles }: { courseTitles: Record<string, string> }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [submitted, setSubmitted] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const answered = PROFILE_QUESTIONS.filter((q) => answers[q.id]).length;
  const result = evaluateProfile(answers);
  const blocks = [...new Set(PROFILE_QUESTIONS.map((q) => q.block))];

  const submit = () => {
    setSubmitted(true);
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const reset = () => {
    setAnswers({});
    setSubmitted(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Répondez sincèrement : il n&apos;y a pas de bonne réponse. Vos réponses ne sont ni enregistrées ni envoyées, le résultat est calculé sur votre appareil.
      </p>

      {blocks.map((block) => (
        <SectionCard key={block} title={PROFILE_BLOCKS[block]}>
          <div className="space-y-6">
            {PROFILE_QUESTIONS.filter((q) => q.block === block).map((q) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="text-sm font-medium">{q.text}</legend>
                {q.hint && <p className="text-xs text-muted-foreground">{q.hint}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((o) => {
                    const checked = answers[q.id] === o.value;
                    return (
                      <label
                        key={o.value}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                          checked ? "border-gold bg-gold-soft" : "hover:bg-muted/50",
                        )}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          value={o.value}
                          checked={checked}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.value }))}
                          className="mt-0.5 accent-[var(--gold)]"
                        />
                        <span>{o.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </SectionCard>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="lg" onClick={submit} disabled={!result}>
          Voir mon profil
        </Button>
        <span className="text-sm text-muted-foreground">
          {answered} / {PROFILE_QUESTIONS.length} réponses
        </span>
      </div>

      {submitted && result && (
        <div ref={resultRef} className="scroll-mt-20 space-y-6">
          {result.priorities.length > 0 && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-gold/50 bg-gold-soft p-4 text-sm">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-gold-text" aria-hidden />
              <div className="space-y-1.5">
                <p className="font-semibold">Avant d&apos;investir en actions</p>
                {result.priorities.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </div>
          )}

          <SectionCard title="Votre profil">
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1.5" aria-hidden>
                {PROFILE_ORDER.map((k) => (
                  <div key={k} className={cn("rounded-md py-2 text-center text-xs font-medium", k === result.profile ? "bg-gold text-background" : "bg-muted text-muted-foreground")}>
                    {PROFILES[k].title}
                  </div>
                ))}
              </div>
              <p className="text-2xl font-semibold">
                Profil <span className="text-gold-text">{PROFILES[result.profile].title.toLowerCase()}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                Score de prise de risque : {result.score} sur {result.maxScore}
                {result.priorities.length > 0 && " (profil ramené à « prudent » à cause des points ci-dessus)"}.
              </p>
              <p className="text-sm">{PROFILES[result.profile].summary}</p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                {PROFILES[result.profile].markers.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </SectionCard>

          {result.strategy.length > 0 && (
            <SectionCard title="Votre stratégie">
              <div className="grid gap-3 sm:grid-cols-2">
                {result.strategy.map((s) => (
                  <div key={s.title} className="rounded-lg border p-4">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {result.courses.some((c) => courseTitles[c]) && (
            <SectionCard title="Pour aller plus loin dans l'Académie">
              <ul className="space-y-2">
                {result.courses
                  .filter((c) => courseTitles[c])
                  .map((c) => (
                    <li key={c}>
                      <Link href={`/academie/${c}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-gold-text hover:underline">
                        {courseTitles[c]}
                        <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
              </ul>
            </SectionCard>
          )}

          <p className="text-xs text-muted-foreground">
            Ce questionnaire est un outil pédagogique pour mieux vous connaître. Il ne remplace pas l&apos;évaluation de votre profil réalisée par votre SGI à
            l&apos;ouverture de votre compte, ni un conseil en investissement personnalisé.
          </p>
          <Button type="button" variant="outline" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden />
            Recommencer
          </Button>
        </div>
      )}
    </div>
  );
}
