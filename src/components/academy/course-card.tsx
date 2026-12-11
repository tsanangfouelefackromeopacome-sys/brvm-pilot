import { CheckCircle2, Clock, Lock } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { COURSE_LEVEL_LABEL, type CourseSummary } from "@/server/queries/academy";
import { ProgressBar } from "./progress-bar";

export function CourseCard({ course }: { course: CourseSummary }) {
  const done = course.lessonCount > 0 && course.completedCount === course.lessonCount;
  return (
    <Link
      href={`/academie/${course.slug}`}
      className="group flex flex-col rounded-xl border bg-card p-5 transition-colors outline-none hover:border-gold/50 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">{COURSE_LEVEL_LABEL[course.level] ?? course.level}</Badge>
        {course.isPremium && (
          <Badge className="border-gold/40 bg-gold-soft text-gold-text" variant="outline">
            {course.locked && <Lock className="size-3" aria-hidden />} Premium
          </Badge>
        )}
        {done && (
          <Badge variant="outline" className="border-positive/40 text-positive">
            <CheckCircle2 className="size-3" aria-hidden /> Terminé
          </Badge>
        )}
      </div>
      <h3 className="mt-3 text-base font-semibold tracking-tight group-hover:text-gold-text">{course.title}</h3>
      <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-muted-foreground">{course.summary}</p>
      <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
        <span>
          {course.lessonCount} leçon{course.lessonCount > 1 ? "s" : ""}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden /> {course.durationMinutes} min
        </span>
        <span className="ml-auto tabular-nums">
          {course.completedCount}/{course.lessonCount}
        </span>
      </div>
      <ProgressBar className="mt-2" value={course.progressPct} label={`Progression du cours ${course.title}`} />
    </Link>
  );
}
