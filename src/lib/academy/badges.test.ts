import { describe, expect, it } from "vitest";
import { computeBadges } from "./badges";

describe("computeBadges", () => {
  it("n'attribue aucun badge sans progression", () => {
    const badges = computeBadges({ lessonsCompleted: 0, coursesCompleted: 0, quizzesPassed: 0, perfectQuizzes: 0 });
    expect(badges.every((b) => !b.earned)).toBe(true);
    expect(badges.every((b) => b.progress === 0)).toBe(true);
  });

  it("attribue les badges selon la progression réelle", () => {
    const badges = computeBadges({ lessonsCompleted: 6, coursesCompleted: 1, quizzesPassed: 1, perfectQuizzes: 0 });
    const earned = badges.filter((b) => b.earned).map((b) => b.code);
    expect(earned).toEqual(["premier_pas", "apprenti", "premier_cours", "quiz_reussi"]);
    expect(badges.find((b) => b.code === "assidu")?.progress).toBe(40);
  });
});
