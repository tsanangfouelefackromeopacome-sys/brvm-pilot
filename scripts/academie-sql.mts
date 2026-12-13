/**
 * Transforme le programme de l'Académie (content/academie/*.md) en migration SQL idempotente.
 *   npx tsx scripts/academie-sql.mts supabase/migrations/AAAAMMJJHHMMSS_nom.sql
 * Sans argument : affiche un résumé (cours, leçons, quiz) sans rien écrire.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { curriculumToSql, parseCourseFile } from "../src/lib/academy/curriculum";

const dir = join(process.cwd(), "content", "academie");
const courses = readdirSync(dir)
  .filter((f) => f.endsWith(".md"))
  .sort()
  .map((f) => parseCourseFile(readFileSync(join(dir, f), "utf8"), f));

for (const c of courses) {
  const chars = c.lessons.reduce((s, l) => s + l.content.length, 0);
  const minutes = c.lessons.reduce((s, l) => s + l.minutes, 0);
  const questions = c.quizzes.reduce((s, q) => s + q.questions.length, 0);
  console.log(
    `${String(c.position).padStart(2)} ${c.slug.padEnd(36)} ${c.modules.length} modules · ${String(c.lessons.length).padStart(2)} leçons · ${minutes} min · ${chars} car. · ${questions} questions`,
  );
}

const target = process.argv[2];
if (target) {
  const header = `-- =============================================================================
-- Académie approfondie : programme généré depuis content/academie/*.md
-- (npx tsx scripts/academie-sql.mts ${target}). Ne pas modifier à la main.
-- Idempotent : met à jour les leçons existantes (progression conservée) et ajoute
-- les nouvelles. Les réglages Premium / publication de l'administrateur sont conservés.
-- =============================================================================
`;
  writeFileSync(target, `${header}\n${curriculumToSql(courses)}\n`);
  console.log(`Écrit : ${target}`);
}
