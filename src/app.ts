import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NotFoundError,
  ValidationError,
  changeBugStatus,
  createBug,
  getBug,
  getBugHistory,
  listAssignees,
  listBugs,
  updateBug,
  validateBugInput,
} from "./bugs.js";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const app = express();
app.use(express.json());
app.use(express.static(resolve(projectRoot, "public")));

function parseBugId(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ValidationError("ID do bug inválido.");
  }
  return id;
}

function queryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** Encaminha erros de handlers async para o middleware de erro do Express. */
function asyncHandler(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get(
  "/api/bugs",
  asyncHandler(async (req, res) => {
    const bugs = await listBugs({
      status: queryString(req.query.status),
      severity: queryString(req.query.severity),
      priority: queryString(req.query.priority),
      environment: queryString(req.query.environment),
      assignee: queryString(req.query.assignee),
      q: queryString(req.query.q),
    });
    res.json(bugs);
  }),
);

app.post(
  "/api/bugs",
  asyncHandler(async (req, res) => {
    const bug = await createBug(validateBugInput(req.body));
    res.status(201).json(bug);
  }),
);

app.get(
  "/api/assignees",
  asyncHandler(async (_req, res) => {
    res.json(await listAssignees());
  }),
);

app.get(
  "/api/bugs/:id",
  asyncHandler(async (req, res) => {
    const id = parseBugId(req);
    const bug = await getBug(id);
    res.json({ ...bug, history: await getBugHistory(id) });
  }),
);

app.patch(
  "/api/bugs/:id",
  asyncHandler(async (req, res) => {
    const id = parseBugId(req);
    res.json(await updateBug(id, validateBugInput(req.body)));
  }),
);

app.patch(
  "/api/bugs/:id/status",
  asyncHandler(async (req, res) => {
    const id = parseBugId(req);
    res.json(await changeBugStatus(id, (req.body as { status?: unknown })?.status));
  }),
);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Rota não encontrada." });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ValidationError || err instanceof NotFoundError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Erro interno do servidor." });
});
