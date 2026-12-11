import { describe, expect, it } from "vitest";
import { lessonSchema, questionSchema } from "./academy-admin";

describe("questionSchema", () => {
  const base = { question: "Que signifie DPA ?", explanation: "", position: 0 };
  it("découpe les réponses saisies une par ligne et accepte le tableau côté serveur", () => {
    const a = questionSchema.parse({ ...base, options: "Dividende par action\n\n Prix d'achat \n", correctNumber: "1" });
    expect(a.options).toEqual(["Dividende par action", "Prix d'achat"]);
    const b = questionSchema.parse({ ...base, options: a.options, correctNumber: 1 });
    expect(b.options).toEqual(a.options);
  });
  it("refuse un numéro de bonne réponse hors liste", () => {
    expect(questionSchema.safeParse({ ...base, options: "A\nB", correctNumber: 3 }).success).toBe(false);
  });
  it("refuse les réponses en double", () => {
    expect(questionSchema.safeParse({ ...base, options: "Oui\noui", correctNumber: 1 }).success).toBe(false);
  });
});

describe("lessonSchema", () => {
  const base = { title: "Introduction", slug: "introduction", content: "", durationMinutes: 5, position: 0, isPublished: true };
  it("accepte un PDF local et une vidéo https", () => {
    const v = lessonSchema.parse({ ...base, videoUrl: "https://youtu.be/abcdef123", pdfUrl: "/docs/guide.pdf", moduleId: "" });
    expect(v.moduleId).toBeNull();
  });
  it("refuse une vidéo non https", () => {
    expect(lessonSchema.safeParse({ ...base, videoUrl: "http://exemple.org/v" }).success).toBe(false);
  });
});
