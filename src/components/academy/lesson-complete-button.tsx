"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setLessonCompletedAction } from "@/server/actions/academy";

export function LessonCompleteButton({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useOptimistic(completed);

  const toggle = () =>
    startTransition(async () => {
      setDone(!done);
      const res = await setLessonCompletedAction({ lessonId, completed: !done });
      if (!res.ok) toast.error(res.error);
      else if (res.data?.completed) toast.success("Leçon terminée. Bravo !");
    });

  return (
    <Button type="button" variant={done ? "outline" : "default"} onClick={toggle} disabled={pending} aria-pressed={done}>
      {done ? <CheckCircle2 className="text-positive" aria-hidden /> : <Circle aria-hidden />}
      {done ? "Leçon terminée" : "Marquer comme terminée"}
    </Button>
  );
}
