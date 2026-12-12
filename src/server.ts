import { app } from "./app.js";
import { DATABASE_URL, initDb } from "./db.js";

const port = Number(process.env.PORT ?? 3000);

try {
  // Garante que as tabelas existem antes de aceitar requisições.
  await initDb();
} catch (err) {
  console.error("Não foi possível conectar ao PostgreSQL.");
  console.error(`DATABASE_URL em uso: ${DATABASE_URL.replace(/:[^:@/]+@/, ":***@")}`);
  console.error("Suba o banco local com `docker compose up -d` ou ajuste a variável DATABASE_URL.");
  console.error(err);
  process.exit(1);
}

app.listen(port, () => {
  console.log(`Bug Tracker rodando em http://localhost:${port}`);
});
