import type { Pool, PoolClient } from "pg";
import { pool } from "./db.js";
import {
  BUG_STATUSES,
  ENVIRONMENTS,
  ENVIRONMENT_LABELS,
  PRIORITIES,
  PRIORITY_LABELS,
  SEVERITIES,
  SEVERITY_LABELS,
  STATUS_LABELS,
  STATUS_TRANSITIONS,
  type Bug,
  type BugHistoryEntry,
  type BugInput,
  type BugStatus,
} from "./types.js";

export class ValidationError extends Error {
  status = 400;
}

export class NotFoundError extends Error {
  status = 404;
}

function isOneOf<T extends readonly string[]>(value: unknown, options: T): value is T[number] {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

export function validateBugInput(body: unknown): BugInput {
  if (typeof body !== "object" || body === null) {
    throw new ValidationError("Corpo da requisição inválido.");
  }
  const data = body as Record<string, unknown>;

  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) {
    throw new ValidationError("O título do bug é obrigatório.");
  }
  if (!isOneOf(data.severity, SEVERITIES)) {
    throw new ValidationError(`Severidade inválida. Valores aceitos: ${SEVERITIES.join(", ")}.`);
  }
  if (!isOneOf(data.priority, PRIORITIES)) {
    throw new ValidationError(`Prioridade inválida. Valores aceitos: ${PRIORITIES.join(", ")}.`);
  }
  if (!isOneOf(data.environment, ENVIRONMENTS)) {
    throw new ValidationError(`Ambiente inválido. Valores aceitos: ${ENVIRONMENTS.join(", ")}.`);
  }

  return {
    title,
    description: typeof data.description === "string" ? data.description.trim() : "",
    severity: data.severity,
    priority: data.priority,
    environment: data.environment,
    assignee: typeof data.assignee === "string" ? data.assignee.trim() : "",
    evidence: typeof data.evidence === "string" ? data.evidence.trim() : "",
  };
}

type Executor = Pool | PoolClient;

/** Linha crua do PostgreSQL: TIMESTAMPTZ volta como Date do driver `pg`. */
interface BugRow extends Omit<Bug, "created_at" | "updated_at"> {
  created_at: Date;
  updated_at: Date;
}

interface BugHistoryRow extends Omit<BugHistoryEntry, "created_at"> {
  created_at: Date;
}

/** Formata como "YYYY-MM-DD HH:MM:SS" em UTC, o formato que a API sempre expôs. */
function formatTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function toBug(row: BugRow): Bug {
  return {
    ...row,
    created_at: formatTimestamp(row.created_at),
    updated_at: formatTimestamp(row.updated_at),
  };
}

function toHistoryEntry(row: BugHistoryRow): BugHistoryEntry {
  return { ...row, created_at: formatTimestamp(row.created_at) };
}

async function addHistory(
  executor: Executor,
  bugId: number,
  action: BugHistoryEntry["action"],
  description: string,
): Promise<void> {
  await executor.query(
    "INSERT INTO bug_history (bug_id, action, description) VALUES ($1, $2, $3)",
    [bugId, action, description],
  );
}

/** Executa `fn` dentro de uma transação, com rollback em caso de erro. */
async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function createBug(input: BugInput): Promise<Bug> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<BugRow>(
      `INSERT INTO bugs (title, description, severity, priority, environment, assignee, evidence)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.title,
        input.description ?? "",
        input.severity,
        input.priority,
        input.environment,
        input.assignee ?? "",
        input.evidence ?? "",
      ],
    );
    const bug = toBug(rows[0]);
    await addHistory(client, bug.id, "criacao", `Bug criado com status "${STATUS_LABELS[bug.status]}".`);
    return bug;
  });
}

export interface BugFilters {
  status?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  assignee?: string;
  q?: string;
}

export async function listBugs(filters: BugFilters): Promise<Bug[]> {
  const conditions: string[] = [];
  const params: string[] = [];

  const addCondition = (column: string, value: string) => {
    params.push(value);
    conditions.push(`${column} = $${params.length}`);
  };

  if (filters.status && isOneOf(filters.status, BUG_STATUSES)) {
    addCondition("status", filters.status);
  }
  if (filters.severity && isOneOf(filters.severity, SEVERITIES)) {
    addCondition("severity", filters.severity);
  }
  if (filters.priority && isOneOf(filters.priority, PRIORITIES)) {
    addCondition("priority", filters.priority);
  }
  if (filters.environment && isOneOf(filters.environment, ENVIRONMENTS)) {
    addCondition("environment", filters.environment);
  }
  if (filters.assignee) {
    addCondition("assignee", filters.assignee);
  }
  if (filters.q) {
    // ILIKE: busca sem diferenciar maiúsculas/minúsculas.
    const term = `%${filters.q}%`;
    params.push(term, term);
    conditions.push(`(title ILIKE $${params.length - 1} OR description ILIKE $${params.length})`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query<BugRow>(
    `SELECT * FROM bugs ${where} ORDER BY created_at DESC, id DESC`,
    params,
  );
  return rows.map(toBug);
}

export async function getBug(id: number, executor: Executor = pool): Promise<Bug> {
  const { rows } = await executor.query<BugRow>("SELECT * FROM bugs WHERE id = $1", [id]);
  if (rows.length === 0) {
    throw new NotFoundError(`Bug #${id} não encontrado.`);
  }
  return toBug(rows[0]);
}

export async function getBugHistory(id: number): Promise<BugHistoryEntry[]> {
  await getBug(id); // garante 404 se o bug não existir
  const { rows } = await pool.query<BugHistoryRow>(
    "SELECT * FROM bug_history WHERE bug_id = $1 ORDER BY created_at ASC, id ASC",
    [id],
  );
  return rows.map(toHistoryEntry);
}

const FIELD_LABELS: Record<keyof BugInput, string> = {
  title: "Título",
  description: "Descrição",
  severity: "Severidade",
  priority: "Prioridade",
  environment: "Ambiente",
  assignee: "Responsável",
  evidence: "Evidências",
};

function displayValue(field: keyof BugInput, value: string): string {
  if (field === "severity") return SEVERITY_LABELS[value as Bug["severity"]] ?? value;
  if (field === "priority") return PRIORITY_LABELS[value as Bug["priority"]] ?? value;
  if (field === "environment") return ENVIRONMENT_LABELS[value as Bug["environment"]] ?? value;
  return value || "(vazio)";
}

export async function updateBug(id: number, input: BugInput): Promise<Bug> {
  return withTransaction(async (client) => {
    const current = await getBug(id, client);

    const changes: string[] = [];
    (Object.keys(FIELD_LABELS) as (keyof BugInput)[]).forEach((field) => {
      const oldValue = String(current[field] ?? "");
      const newValue = String(input[field] ?? "");
      if (oldValue !== newValue) {
        changes.push(
          `${FIELD_LABELS[field]}: "${displayValue(field, oldValue)}" → "${displayValue(field, newValue)}"`,
        );
      }
    });

    const { rows } = await client.query<BugRow>(
      `UPDATE bugs
       SET title = $1, description = $2, severity = $3, priority = $4, environment = $5,
           assignee = $6, evidence = $7, updated_at = now()
       WHERE id = $8
       RETURNING *`,
      [
        input.title,
        input.description ?? "",
        input.severity,
        input.priority,
        input.environment,
        input.assignee ?? "",
        input.evidence ?? "",
        id,
      ],
    );

    if (changes.length > 0) {
      await addHistory(client, id, "edicao", `Bug editado. ${changes.join("; ")}.`);
    }

    return toBug(rows[0]);
  });
}

export async function changeBugStatus(id: number, newStatus: unknown): Promise<Bug> {
  if (!isOneOf(newStatus, BUG_STATUSES)) {
    throw new ValidationError(`Status inválido. Valores aceitos: ${BUG_STATUSES.join(", ")}.`);
  }

  return withTransaction(async (client) => {
    const bug = await getBug(id, client);
    const allowed = STATUS_TRANSITIONS[bug.status];

    if (!allowed.includes(newStatus as BugStatus)) {
      const allowedLabels = allowed.map((s) => STATUS_LABELS[s]).join(", ") || "nenhuma (status final)";
      throw new ValidationError(
        `Transição inválida: de "${STATUS_LABELS[bug.status]}" não é possível ir para "${STATUS_LABELS[newStatus as BugStatus]}". Transições permitidas: ${allowedLabels}.`,
      );
    }

    const { rows } = await client.query<BugRow>(
      "UPDATE bugs SET status = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [newStatus, id],
    );
    await addHistory(
      client,
      id,
      "status",
      `Status alterado de "${STATUS_LABELS[bug.status]}" para "${STATUS_LABELS[newStatus as BugStatus]}".`,
    );

    return toBug(rows[0]);
  });
}

export async function listAssignees(): Promise<string[]> {
  const { rows } = await pool.query<{ assignee: string }>(
    "SELECT DISTINCT assignee FROM bugs WHERE assignee <> '' ORDER BY assignee ASC",
  );
  return rows.map((row) => row.assignee);
}
