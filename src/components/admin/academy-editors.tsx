"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { useForm, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { CheckboxField as Checkbox } from "@/components/forms/checkbox-field";
import { Field, FormAlert } from "@/components/forms/field";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ACADEMY_CATEGORIES } from "@/lib/content/constants";
import {
  courseSchema,
  lessonSchema,
  questionSchema,
  quizSchema,
  type CourseInput,
  type CourseValues,
  type LessonInput,
  type LessonValues,
  type QuestionInput,
  type QuestionValues,
  type QuizInput,
  type QuizValues,
} from "@/lib/validation/academy-admin";
import { slugify } from "@/lib/validation/cms";
import { addModuleAction, saveCourseAction, saveLessonAction, saveQuestionAction, saveQuizAction } from "@/server/actions/admin/academy";
import type { ActionResult } from "@/server/actions/types";

// -----------------------------------------------------------------------------
// Briques communes
// -----------------------------------------------------------------------------

/** Bouton + boîte de dialogue ; le formulaire n'est monté qu'à l'ouverture. */
function FormDialog({
  edit,
  newLabel,
  title,
  description,
  wide,
  children,
}: {
  edit?: boolean;
  newLabel: string;
  title: string;
  description?: string;
  wide?: boolean;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {edit ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil aria-hidden /> Modifier
        </Button>
      ) : (
        <Button type="button" size="sm" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> {newLabel}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={wide ? "max-h-[90dvh] overflow-y-auto sm:max-w-3xl" : "max-h-[90dvh] overflow-y-auto sm:max-w-lg"}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {open && children(() => setOpen(false))}
        </DialogContent>
      </Dialog>
    </>
  );
}

function useServerSubmit<I extends FieldValues, O>(form: UseFormReturn<I, unknown, O>, onDone: () => void) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submit = (call: (values: O) => Promise<ActionResult<unknown>>) =>
    form.handleSubmit((values) => {
      setServerError(null);
      startTransition(async () => {
        const res = await call(values);
        if (res.ok) {
          toast.success(res.message ?? "Enregistré.");
          onDone();
        } else {
          setServerError(res.error);
          if (res.fieldErrors) for (const [k, m] of Object.entries(res.fieldErrors)) form.setError(k as Path<I>, { message: m[0] });
        }
      });
    });
  return { serverError, pending, submit };
}

function Actions({ pending, onCancel }: { pending: boolean; onCancel: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Annuler
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </div>
  );
}

/** Génère l'identifiant d'URL depuis le titre tant qu'il n'a pas été modifié à la main. */
function useAutoSlug<I extends { title: string; slug: string }>(form: UseFormReturn<I, unknown, unknown>, enabled: boolean) {
  return {
    title: form.register("title" as Path<I>, {
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        // Le slug suit le titre tant que l'administrateur ne l'a pas modifié lui-même.
        if (enabled && !form.getFieldState("slug" as Path<I>).isDirty) {
          form.setValue("slug" as Path<I>, slugify(e.target.value) as never, { shouldValidate: false, shouldDirty: false });
        }
      },
    }),
    slug: form.register("slug" as Path<I>),
  };
}

// -----------------------------------------------------------------------------
// Cours
// -----------------------------------------------------------------------------

export interface EditableCourse {
  id: string;
  title: string;
  slug: string;
  category: string;
  level: string;
  summary: string;
  is_premium: boolean;
  is_published: boolean;
  position: number;
}

function CourseForm({ course, onDone }: { course?: EditableCourse; onDone: () => void }) {
  const form = useForm<CourseInput, unknown, CourseValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: {
      title: course?.title ?? "",
      slug: course?.slug ?? "",
      category: (course?.category as CourseInput["category"]) ?? "comprendre_brvm",
      level: (course?.level as CourseInput["level"]) ?? "debutant",
      summary: course?.summary ?? "",
      isPremium: course?.is_premium ?? false,
      isPublished: course?.is_published ?? false,
      position: course?.position ?? 0,
    },
  });
  const { errors } = form.formState;
  const { serverError, pending, submit } = useServerSubmit(form, onDone);
  const reg = useAutoSlug(form as never, !course);

  return (
    <form onSubmit={submit((v) => saveCourseAction(course?.id ?? null, v))} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="title" label="Titre" error={errors.title?.message} className="sm:col-span-2">
          <Input id="title" className="h-10" {...reg.title} />
        </Field>
        <Field id="slug" label="Identifiant d'URL" error={errors.slug?.message} hint="/academie/identifiant">
          <Input id="slug" className="h-10" {...reg.slug} />
        </Field>
        <Field id="position" label="Ordre d'affichage" error={errors.position?.message}>
          <Input id="position" type="number" min={0} max={999} className="h-10" {...form.register("position")} />
        </Field>
        <Field id="category" label="Catégorie" error={errors.category?.message}>
          <NativeSelect id="category" {...form.register("category")}>
            {ACADEMY_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="level" label="Niveau" error={errors.level?.message}>
          <NativeSelect id="level" {...form.register("level")}>
            <option value="debutant">Débutant</option>
            <option value="intermediaire">Intermédiaire</option>
            <option value="avance">Avancé</option>
          </NativeSelect>
        </Field>
        <Field id="summary" label="Résumé" error={errors.summary?.message} className="sm:col-span-2">
          <Textarea id="summary" rows={3} {...form.register("summary")} />
        </Field>
        <Checkbox id="isPremium" label="Réservé Premium" hint="Les leçons ne sont lisibles qu'avec un accès Premium (vérifié en base)." {...form.register("isPremium")} />
        <Checkbox id="isPublished" label="Publié dans le catalogue" {...form.register("isPublished")} />
      </div>
      <Actions pending={pending} onCancel={onDone} />
    </form>
  );
}

export function CourseEditorDialog({ course }: { course?: EditableCourse }) {
  return (
    <FormDialog edit={Boolean(course)} newLabel="Nouveau cours" title={course ? "Modifier le cours" : "Nouveau cours"}>
      {(close) => <CourseForm course={course} onDone={close} />}
    </FormDialog>
  );
}

// -----------------------------------------------------------------------------
// Modules
// -----------------------------------------------------------------------------

export function AddModuleForm({ courseId }: { courseId: string }) {
  const [title, setTitle] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await addModuleAction(courseId, { title });
          if (res.ok) {
            toast.success(res.message ?? "Module ajouté.");
            setTitle("");
          } else toast.error(res.fieldErrors?.title?.[0] ?? res.error);
        });
      }}
    >
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre du nouveau module" aria-label="Titre du nouveau module" className="h-9" />
      <Button type="submit" size="sm" variant="outline" className="h-9" disabled={pending || title.trim().length < 2}>
        Ajouter
      </Button>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Leçons
// -----------------------------------------------------------------------------

export interface EditableLesson {
  id: string;
  title: string;
  slug: string;
  module_id: string | null;
  content: string;
  video_url: string | null;
  pdf_url: string | null;
  duration_minutes: number;
  position: number;
  is_published: boolean;
}

function LessonForm({ courseId, modules, lesson, nextPosition, onDone }: { courseId: string; modules: { id: string; title: string }[]; lesson?: EditableLesson; nextPosition: number; onDone: () => void }) {
  const form = useForm<LessonInput, unknown, LessonValues>({
    resolver: zodResolver(lessonSchema),
    defaultValues: {
      title: lesson?.title ?? "",
      slug: lesson?.slug ?? "",
      moduleId: lesson?.module_id ?? modules[0]?.id ?? "",
      content: lesson?.content ?? "",
      videoUrl: lesson?.video_url ?? "",
      pdfUrl: lesson?.pdf_url ?? "",
      durationMinutes: lesson?.duration_minutes ?? 5,
      position: lesson?.position ?? nextPosition,
      isPublished: lesson?.is_published ?? false,
    },
  });
  const { errors } = form.formState;
  const { serverError, pending, submit } = useServerSubmit(form, onDone);
  const reg = useAutoSlug(form as never, !lesson);

  return (
    <form onSubmit={submit((v) => saveLessonAction(lesson?.id ?? null, courseId, v))} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="title" label="Titre" error={errors.title?.message} className="sm:col-span-2">
          <Input id="title" className="h-10" {...reg.title} />
        </Field>
        <Field id="slug" label="Identifiant d'URL" error={errors.slug?.message}>
          <Input id="slug" className="h-10" {...reg.slug} />
        </Field>
        <Field id="moduleId" label="Module" error={errors.moduleId?.message}>
          <NativeSelect id="moduleId" {...form.register("moduleId")}>
            <option value="">Sans module</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="content" label="Contenu" error={errors.content?.message} hint="Mise en forme : ## titre, - liste, **gras**." className="sm:col-span-2">
          <Textarea id="content" rows={12} className="font-mono text-xs" {...form.register("content")} />
        </Field>
        <Field id="videoUrl" label="Vidéo" optional error={errors.videoUrl?.message} hint="YouTube et Vimeo s'affichent dans la leçon.">
          <Input id="videoUrl" type="url" className="h-10" placeholder="https://…" {...form.register("videoUrl")} />
        </Field>
        <Field id="pdfUrl" label="Document PDF" optional error={errors.pdfUrl?.message}>
          <Input id="pdfUrl" className="h-10" placeholder="https://… ou /documents/…" {...form.register("pdfUrl")} />
        </Field>
        <Field id="durationMinutes" label="Durée (minutes)" error={errors.durationMinutes?.message}>
          <Input id="durationMinutes" type="number" min={1} max={600} className="h-10" {...form.register("durationMinutes")} />
        </Field>
        <Field id="position" label="Ordre dans le cours" error={errors.position?.message}>
          <Input id="position" type="number" min={0} max={999} className="h-10" {...form.register("position")} />
        </Field>
        <Checkbox id="isPublished" label="Leçon publiée" {...form.register("isPublished")} />
      </div>
      <Actions pending={pending} onCancel={onDone} />
    </form>
  );
}

export function LessonEditorDialog(props: { courseId: string; modules: { id: string; title: string }[]; lesson?: EditableLesson; nextPosition: number }) {
  return (
    <FormDialog edit={Boolean(props.lesson)} newLabel="Nouvelle leçon" title={props.lesson ? "Modifier la leçon" : "Nouvelle leçon"} wide>
      {(close) => <LessonForm {...props} onDone={close} />}
    </FormDialog>
  );
}

// -----------------------------------------------------------------------------
// Quiz
// -----------------------------------------------------------------------------

export interface EditableQuiz {
  id: string;
  title: string;
  description: string;
  pass_score: number;
  is_published: boolean;
}

function QuizForm({ courseId, quiz, onDone }: { courseId: string; quiz?: EditableQuiz; onDone: () => void }) {
  const form = useForm<QuizInput, unknown, QuizValues>({
    resolver: zodResolver(quizSchema),
    defaultValues: { title: quiz?.title ?? "", description: quiz?.description ?? "", passScore: quiz?.pass_score ?? 70, isPublished: quiz?.is_published ?? false },
  });
  const { errors } = form.formState;
  const { serverError, pending, submit } = useServerSubmit(form, onDone);
  return (
    <form onSubmit={submit((v) => saveQuizAction(quiz?.id ?? null, courseId, v))} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="title" label="Titre" error={errors.title?.message}>
        <Input id="title" className="h-10" {...form.register("title")} />
      </Field>
      <Field id="description" label="Description" optional error={errors.description?.message}>
        <Textarea id="description" rows={2} {...form.register("description")} />
      </Field>
      <Field id="passScore" label="Score de réussite (%)" error={errors.passScore?.message}>
        <Input id="passScore" type="number" min={0} max={100} className="h-10 w-32" {...form.register("passScore")} />
      </Field>
      <Checkbox id="isPublished" label="Quiz publié" {...form.register("isPublished")} />
      <Actions pending={pending} onCancel={onDone} />
    </form>
  );
}

export function QuizEditorDialog(props: { courseId: string; quiz?: EditableQuiz }) {
  return (
    <FormDialog edit={Boolean(props.quiz)} newLabel="Nouveau quiz" title={props.quiz ? "Modifier le quiz" : "Nouveau quiz"}>
      {(close) => <QuizForm {...props} onDone={close} />}
    </FormDialog>
  );
}

// -----------------------------------------------------------------------------
// Questions
// -----------------------------------------------------------------------------

export interface EditableQuestion {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  position: number;
}

function QuestionForm({ quizId, question, nextPosition, onDone }: { quizId: string; question?: EditableQuestion; nextPosition: number; onDone: () => void }) {
  const form = useForm<QuestionInput, unknown, QuestionValues>({
    resolver: zodResolver(questionSchema),
    defaultValues: {
      question: question?.question ?? "",
      options: question?.options.join("\n") ?? "",
      correctNumber: question ? question.correct_index + 1 : 1,
      explanation: question?.explanation ?? "",
      position: question?.position ?? nextPosition,
    },
  });
  const { errors } = form.formState;
  const { serverError, pending, submit } = useServerSubmit(form, onDone);
  return (
    <form onSubmit={submit((v) => saveQuestionAction(question?.id ?? null, quizId, v))} noValidate className="space-y-4">
      {serverError && <FormAlert kind="error">{serverError}</FormAlert>}
      <Field id="question" label="Question" error={errors.question?.message}>
        <Textarea id="question" rows={2} {...form.register("question")} />
      </Field>
      <Field id="options" label="Réponses proposées" error={errors.options?.message} hint="Une réponse par ligne, de 2 à 6.">
        <Textarea id="options" rows={5} {...form.register("options")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="correctNumber" label="Numéro de la bonne réponse" error={errors.correctNumber?.message}>
          <Input id="correctNumber" type="number" min={1} max={6} className="h-10" {...form.register("correctNumber")} />
        </Field>
        <Field id="position" label="Ordre" error={errors.position?.message}>
          <Input id="position" type="number" min={0} max={999} className="h-10" {...form.register("position")} />
        </Field>
      </div>
      <Field id="explanation" label="Explication affichée après la correction" optional error={errors.explanation?.message}>
        <Textarea id="explanation" rows={3} {...form.register("explanation")} />
      </Field>
      <Actions pending={pending} onCancel={onDone} />
    </form>
  );
}

export function QuestionEditorDialog(props: { quizId: string; question?: EditableQuestion; nextPosition: number }) {
  return (
    <FormDialog edit={Boolean(props.question)} newLabel="Ajouter une question" title={props.question ? "Modifier la question" : "Nouvelle question"} description="Les bonnes réponses ne sont jamais envoyées aux membres : la correction se fait en base.">
      {(close) => <QuestionForm {...props} onDone={close} />}
    </FormDialog>
  );
}
