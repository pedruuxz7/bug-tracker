import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// Banco de teste separado do de desenvolvimento; pode ser trocado via
// variável de ambiente TEST_DATABASE_URL.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://bug_tracker:bug_tracker@localhost:5432/bug_tracker_test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // Prepara o banco PostgreSQL de teste (cria se não existir e limpa as
    // tabelas) e sobe a aplicação apontando para ele.
    command: `TEST_DATABASE_URL=${TEST_DATABASE_URL} npx tsx scripts/prepare-test-db.ts && DATABASE_URL=${TEST_DATABASE_URL} PORT=${PORT} npx tsx src/server.ts`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
