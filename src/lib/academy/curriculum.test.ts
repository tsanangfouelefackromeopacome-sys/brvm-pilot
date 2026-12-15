import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACADEMY_CATEGORIES } from "@/lib/content/constants";
import { COURSE_CATEGORY_CODES } from "@/lib/validation/academy-admin";
import { curriculumToSql, parseCourseFile, readingMinutes } from "./curriculum";

const dir = join(process.cwd(), "content", "academie");
const files = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
const courses = files.map((f) => parseCourseFile(readFileSync(join(dir, f), "utf8"), f));

/** Leçons déjà publiées avant l'enrichissement : elles doivent garder leur adresse (progression des membres). */
const EXISTING = {
  "comprendre-la-brvm": ["quest-ce-que-la-brvm", "les-acteurs-du-marche", "lire-une-cote-et-un-indice"],
  "debuter-en-bourse": ["avant-dinvestir", "ouvrir-un-compte-titres", "passer-son-premier-ordre"],
  "comprendre-les-actions": ["ce-que-represente-une-action", "pourquoi-le-cours-varie"],
  "comprendre-les-dividendes": ["les-dates-cles-dun-dividende", "calculer-un-rendement"],
  "lire-les-etats-financiers": ["le-compte-de-resultat", "le-bilan"],
  "analyser-une-entreprise": ["comprendre-le-modele-economique", "les-ratios-essentiels"],
  "construire-un-portefeuille": ["objectifs-et-horizon", "diversifier-intelligemment"],
  "gerer-les-risques": ["les-principaux-risques", "se-proteger-des-arnaques"],
  "comprendre-sgi-et-opcvm": ["le-role-de-la-sgi", "les-opcvm-sicav-et-fcp"],
};

describe("programme de l'Académie", () => {
  it("compte treize parcours, un par catégorie, aux positions 1 à 13", () => {
    expect(courses).toHaveLength(13);
    expect(courses.map((c) => c.position).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(new Set(courses.map((c) => c.category)).size).toBe(13);
    for (const c of courses) {
      expect(COURSE_CATEGORY_CODES).toContain(c.category);
      expect(ACADEMY_CATEGORIES.map((a) => a.code)).toContain(c.category);
    }
  });

  it("range les parcours en trois niveaux : Débutant gratuit d'abord, puis Intermédiaire et Expert en Premium", () => {
    const ordered = [...courses].sort((x, y) => x.position - y.position);
    const rank = { debutant: 0, intermediaire: 1, expert: 2 } as const;
    // L'ordre d'apprentissage suit les niveaux
    expect(ordered.map((c) => rank[c.level])).toEqual([...ordered.map((c) => rank[c.level])].sort((x, y) => x - y));
    expect(new Set(courses.map((c) => c.level))).toEqual(new Set(["debutant", "intermediaire", "expert"]));
    for (const c of courses) expect(c.premium, c.slug).toBe(c.level !== "debutant");
    // La présentation publique (page d'accueil) reprend les mêmes niveaux, dans le même ordre
    expect(ACADEMY_CATEGORIES.map((a) => [a.code, a.level])).toEqual(ordered.map((c) => [c.category, c.level]));
  });

  it("conserve toutes les leçons déjà publiées", () => {
    for (const [slug, lessons] of Object.entries(EXISTING)) {
      const course = courses.find((c) => c.slug === slug);
      expect(course, slug).toBeDefined();
      for (const l of lessons) expect(course!.lessons.map((x) => x.slug), `${slug}/${l}`).toContain(l);
    }
  });

  it("respecte les contraintes de la base de données", () => {
    for (const c of courses) {
      expect(c.title.length).toBeGreaterThanOrEqual(3);
      expect(c.title.length).toBeLessThanOrEqual(160);
      expect(c.summary.length).toBeLessThanOrEqual(400);
      expect(c.modules.length).toBeGreaterThanOrEqual(2);
      for (const m of c.modules) expect(m.title.length).toBeLessThanOrEqual(160);
      for (const l of c.lessons) {
        expect(l.slug).toMatch(/^[a-z0-9-]{2,80}$/);
        expect(l.title.length).toBeLessThanOrEqual(160);
        expect(l.minutes).toBeGreaterThanOrEqual(3);
        expect(l.minutes).toBeLessThanOrEqual(600);
      }
      expect(c.quizzes.length).toBeGreaterThanOrEqual(1);
      for (const q of c.quizzes) {
        expect(q.title.length).toBeLessThanOrEqual(160);
        expect(q.questions.length).toBeGreaterThanOrEqual(8);
        for (const x of q.questions) {
          expect(x.question.length).toBeGreaterThanOrEqual(5);
          expect(x.question.length).toBeLessThanOrEqual(500);
          expect(x.options.length).toBeGreaterThanOrEqual(2);
          expect(x.options.length).toBeLessThanOrEqual(6);
          expect(x.correct).toBeLessThan(x.options.length);
          expect(x.explanation.length).toBeGreaterThan(10);
        }
      }
    }
  });

  it("propose des leçons détaillées, chacune avec un encadré « À retenir » ou une conclusion", () => {
    for (const c of courses) {
      expect(c.lessons.length).toBeGreaterThanOrEqual(6);
      for (const l of c.lessons) {
        expect(l.content.length, `${c.slug}/${l.slug}`).toBeGreaterThan(1500);
        expect(l.content, `${c.slug}/${l.slug}`).toMatch(/> \*\*(À retenir|Conclusion)/);
      }
    }
  });

  it("n'utilise que la mise en forme gérée par l'affichage (ni italique, ni lien)", () => {
    for (const c of courses) {
      for (const l of c.lessons) {
        expect(l.content, `${c.slug}/${l.slug}`).not.toMatch(/(?<![*\w])\*(?!\*)[^*\n]+\*(?!\*)/);
        expect(l.content, `${c.slug}/${l.slug}`).not.toMatch(/\]\(/);
      }
    }
  });

  it("signale les exemples chiffrés comme fictifs et ne donne aucune consigne d'achat", () => {
    for (const c of courses) {
      for (const l of c.lessons) {
        const text = l.content.toLowerCase();
        expect(text, `${c.slug}/${l.slug}`).not.toMatch(/nous (vous )?recommandons d'acheter|achetez (l'action|ce titre)|vendez (l'action|ce titre)/);
        expect(text).not.toContain("garanti à 100");
      }
    }
    const examples = courses.flatMap((c) => c.lessons).filter((l) => /\*\*exemple/i.test(l.content));
    expect(examples.length).toBeGreaterThan(40);
    for (const l of examples) {
      const labels = l.content.match(/> \*\*Exemple[^*]*\*\*/g) ?? [];
      for (const label of labels) expect(label, l.slug).toMatch(/fictif|d'usage/i);
    }
  });

  it("garde les leçons et quiz uniques dans tout le programme", () => {
    const quizTitles = courses.flatMap((c) => c.quizzes.map((q) => q.title));
    expect(new Set(quizTitles).size).toBe(quizTitles.length);
    const courseSlugs = courses.map((c) => c.slug);
    expect(new Set(courseSlugs).size).toBe(courseSlugs.length);
  });
});

describe("lecture du format", () => {
  const sample = `---
slug: essai
category: comprendre_brvm
title: Essai
level: debutant
position: 1
summary: Résumé
---

@module Module un

@lesson premiere | Première leçon

Texte **gras**.

@quiz Quiz d'essai | Description

? Question une ?
- Non
- [x] Oui
= Parce que.
`;

  it("lit modules, leçons et quiz", () => {
    const c = parseCourseFile(sample);
    expect(c.premium).toBe(false);
    // Intermédiaire et Expert : réservés au Premium, sans réglage à part
    expect(parseCourseFile(sample.replace("level: debutant", "level: intermediaire")).premium).toBe(true);
    expect(parseCourseFile(sample.replace("level: debutant", "level: expert")).premium).toBe(true);
    expect(() => parseCourseFile(sample.replace("level: debutant", "level: avance"))).toThrow(/niveau invalide/);
    expect(c.modules).toEqual([{ position: 1, title: "Module un" }]);
    expect(c.lessons[0]).toMatchObject({ slug: "premiere", title: "Première leçon", content: "Texte **gras**.", modulePosition: 1, position: 1 });
    expect(c.quizzes[0].questions[0]).toEqual({ question: "Question une ?", options: ["Non", "Oui"], correct: 1, explanation: "Parce que." });
  });

  it("refuse une question sans bonne réponse et du texte hors leçon", () => {
    expect(() => parseCourseFile(sample.replace("- [x] Oui", "- Oui"))).toThrow(/sans bonne réponse/);
    expect(() => parseCourseFile(sample.replace("@module Module un\n", "Texte perdu\n@module Module un\n"))).toThrow(/hors leçon/);
  });

  it("calcule une durée de lecture minimale de 3 minutes", () => {
    expect(readingMinutes("un deux trois")).toBe(3);
    expect(readingMinutes("mot ".repeat(1300))).toBe(10);
  });

  it("produit un SQL qui échappe les apostrophes et ne touche pas aux réglages Premium existants", () => {
    const sql = curriculumToSql([parseCourseFile(sample.replace("title: Essai", "title: L'essai"))]);
    expect(sql).toContain("'L''essai'");
    expect(sql).toMatch(/on conflict \(slug\) do update set category = excluded\.category, title = excluded\.title, summary = excluded\.summary,\s+level = excluded\.level, position = excluded\.position;/);
    expect(sql).not.toMatch(/is_premium = excluded/);
    expect(sql).toContain("on conflict (course_id, slug) do update");
  });
});
