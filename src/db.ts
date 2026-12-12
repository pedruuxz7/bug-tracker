import { Pool } from "pg";

/**
 * Conexão com o PostgreSQL.
 *
 * A string de conexão vem da variável de ambiente DATABASE_URL.
 * O padrão abaixo combina com o docker-compose.yml do projeto, então,
 * para desenvolvimento local, basta subir o banco com `docker compose up -d`
 * e rodar a aplicação sem configurar nada.
 */
export const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgres://bug_tracker:bug_tracker@localhost:5432/bug_tracker";

export const pool = new Pool({ connectionString: DATABASE_URL });

/**
 * Cria as tabelas se ainda não existirem. É chamado na inicialização
 * do servidor, então não há passo manual de migração para rodar o projeto.
 */
export async function initDb(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bugs (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      severity TEXT NOT NULL CHECK (severity IN ('baixa', 'media', 'alta', 'critica')),
      priority TEXT NOT NULL CHECK (priority IN ('baixa', 'media', 'alta')),
      environment TEXT NOT NULL CHECK (environment IN ('desenvolvimento', 'homologacao', 'producao')),
      assignee TEXT NOT NULL DEFAULT '',
      evidence TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'em_correcao', 'retestar', 'fechado')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS bug_history (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      bug_id INTEGER NOT NULL REFERENCES bugs(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('criacao', 'edicao', 'status')),
      description TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_bug_history_bug_id ON bug_history(bug_id);
  `);
}
