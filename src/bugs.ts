import { db } from "./db.js";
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

function addHistory(bugId: number, action: BugHistoryEntry["action"], description: string): void {
  db.prepare("INSERT INTO bug_history (bug_id, action, description) VALUES (?, ?, ?)").run(
    bugId,
    action,
    description,
  );
}

export function createBug(input: BugInput): Bug {
  const result = db
    .prepare(
      `INSERT INTO bugs (title, description, severity, priority, environment, assignee, evidence)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.title,
      input.description ?? "",
      input.severity,
      input.priority,
      input.environment,
      input.assignee ?? "",
      input.evidence ?? "",
    );

  const bug = getBug(Number(result.lastInsertRowid));
  addHistory(bug.id, "criacao", `Bug criado com status "${STATUS_LABELS[bug.status]}".`);
  return bug;
}

export interface BugFilters {
  status?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  assignee?: string;
  q?: string;
}

export function listBugs(filters: BugFilters): Bug[] {
  const conditions: string[] = [];
  const params: string[] = [];

  if (filters.status && isOneOf(filters.status, BUG_STATUSES)) {
    conditions.push("status = ?");
    params.push(filters.status);
  }
  if (filters.severity && isOneOf(filters.severity, SEVERITIES)) {
    conditions.push("severity = ?");
    params.push(filters.severity);
  }
  if (filters.priority && isOneOf(filters.priority, PRIORITIES)) {
    conditions.push("priority = ?");
    params.push(filters.priority);
  }
  if (filters.environment && isOneOf(filters.environment, ENVIRONMENTS)) {
    conditions.push("environment = ?");
    params.push(filters.environment);
  }
  if (filters.assignee) {
    conditions.push("assignee = ?");
    params.push(filters.assignee);
  }
  if (filters.q) {
    conditions.push("(title LIKE ? OR description LIKE ?)");
    const term = `%${filters.q}%`;
    params.push(term, term);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM bugs ${where} ORDER BY created_at DESC, id DESC`)
    .all(...params) as unknown as Bug[];
}

export function getBug(id: number): Bug {
  const bug = db.prepare("SELECT * FROM bugs WHERE id = ?").get(id) as unknown as Bug | undefined;
  if (!bug) {
    throw new NotFoundError(`Bug #${id} não encontrado.`);
  }
  return bug;
}

export function getBugHistory(id: number): BugHistoryEntry[] {
  getBug(id); // garante 404 se o bug não existir
  return db
    .prepare("SELECT * FROM bug_history WHERE bug_id = ? ORDER BY created_at ASC, id ASC")
    .all(id) as unknown as BugHistoryEntry[];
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

export function updateBug(id: number, input: BugInput): Bug {
  const current = getBug(id);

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

  db.prepare(
    `UPDATE bugs
     SET title = ?, description = ?, severity = ?, priority = ?, environment = ?,
         assignee = ?, evidence = ?, updated_at = datetime('now')
     WHERE id = ?`,
  ).run(
    input.title,
    input.description ?? "",
    input.severity,
    input.priority,
    input.environment,
    input.assignee ?? "",
    input.evidence ?? "",
    id,
  );

  if (changes.length > 0) {
    addHistory(id, "edicao", `Bug editado. ${changes.join("; ")}.`);
  }

  return getBug(id);
}

export function changeBugStatus(id: number, newStatus: unknown): Bug {
  if (!isOneOf(newStatus, BUG_STATUSES)) {
    throw new ValidationError(`Status inválido. Valores aceitos: ${BUG_STATUSES.join(", ")}.`);
  }

  const bug = getBug(id);
  const allowed = STATUS_TRANSITIONS[bug.status];

  if (!allowed.includes(newStatus as BugStatus)) {
    const allowedLabels = allowed.map((s) => STATUS_LABELS[s]).join(", ") || "nenhuma (status final)";
    throw new ValidationError(
      `Transição inválida: de "${STATUS_LABELS[bug.status]}" não é possível ir para "${STATUS_LABELS[newStatus as BugStatus]}". Transições permitidas: ${allowedLabels}.`,
    );
  }

  db.prepare("UPDATE bugs SET status = ?, updated_at = datetime('now') WHERE id = ?").run(newStatus, id);
  addHistory(
    id,
    "status",
    `Status alterado de "${STATUS_LABELS[bug.status]}" para "${STATUS_LABELS[newStatus as BugStatus]}".`,
  );

  return getBug(id);
}

export function listAssignees(): string[] {
  const rows = db
    .prepare("SELECT DISTINCT assignee FROM bugs WHERE assignee <> '' ORDER BY assignee ASC")
    .all() as unknown as { assignee: string }[];
  return rows.map((row) => row.assignee);
}
