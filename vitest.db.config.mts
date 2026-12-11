import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests d'intégration contre la base Supabase LOCALE (RLS, droits, fonctions).
// Prérequis : `npm run db:start` puis `.env.local` renseigné (voir docs/INSTALLATION.md).
try {
  process.loadEnvFile(".env.local");
} catch {
  // Variables fournies par l'environnement (CI)
}

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
