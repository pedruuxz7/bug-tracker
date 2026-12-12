/**
 * Prepara o banco de teste dos E2E antes de a aplicação subir:
 * 1. Cria o banco de teste se ele ainda não existir;
 * 2. Apaga as tabelas, para a aplicação recriá-las vazias na inicialização.
 *
 * A conexão vem de TEST_DATABASE_URL (padrão: banco bug_tracker_test no
 * PostgreSQL local do docker-compose.yml).
 */
import { Client } from "pg";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgres://bug_tracker:bug_tracker@localhost:5432/bug_tracker_test";

const url = new URL(testDatabaseUrl);
const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));

if (!databaseName.endsWith("_test")) {
  console.error(
    `Recusando preparar o banco "${databaseName}": o banco de teste precisa terminar em "_test".`,
  );
  process.exit(1);
}

// Conecta no banco de manutenção "postgres" para poder criar o banco de teste.
const maintenanceUrl = new URL(testDatabaseUrl);
maintenanceUrl.pathname = "/postgres";

const maintenance = new Client({ connectionString: maintenanceUrl.toString() });
await maintenance.connect();
try {
  const { rows } = await maintenance.query("SELECT 1 FROM pg_database WHERE datname = $1", [
    databaseName,
  ]);
  if (rows.length === 0) {
    // Nome de banco não pode ser parâmetro; databaseName já foi validado acima
    // e as aspas duplas são escapadas.
    try {
      await maintenance.query(`CREATE DATABASE "${databaseName.replaceAll('"', '""')}"`);
    } catch (err) {
      if ((err as { code?: string }).code === "42501") {
        console.error(
          `O usuário da conexão não tem permissão para criar o banco "${databaseName}".\n` +
            "Suba o banco com `docker compose up -d` (ele já cria o banco de teste) " +
            `ou crie manualmente: CREATE DATABASE ${databaseName};`,
        );
        process.exit(1);
      }
      throw err;
    }
    console.log(`Banco de teste "${databaseName}" criado.`);
  }
} finally {
  await maintenance.end();
}

const testDb = new Client({ connectionString: testDatabaseUrl });
await testDb.connect();
try {
  await testDb.query("DROP TABLE IF EXISTS bug_history, bugs CASCADE");
} finally {
  await testDb.end();
}

console.log(`Banco de teste "${databaseName}" limpo e pronto.`);
