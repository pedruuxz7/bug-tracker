export const BUG_STATUSES = ["aberto", "em_correcao", "retestar", "fechado"] as const;
export type BugStatus = (typeof BUG_STATUSES)[number];

export const SEVERITIES = ["baixa", "media", "alta", "critica"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const PRIORITIES = ["baixa", "media", "alta"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ENVIRONMENTS = ["desenvolvimento", "homologacao", "producao"] as const;
export type BugEnvironment = (typeof ENVIRONMENTS)[number];

/**
 * Transições de status permitidas.
 * Fluxo principal: aberto → em correção → retestar → fechado.
 * Se o bug for reprovado no reteste, ele volta de "retestar" para "em correção".
 */
export const STATUS_TRANSITIONS: Record<BugStatus, BugStatus[]> = {
  aberto: ["em_correcao"],
  em_correcao: ["retestar"],
  retestar: ["fechado", "em_correcao"],
  fechado: [],
};

export const STATUS_LABELS: Record<BugStatus, string> = {
  aberto: "Aberto",
  em_correcao: "Em correção",
  retestar: "Retestar",
  fechado: "Fechado",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  critica: "Crítica",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};

export const ENVIRONMENT_LABELS: Record<BugEnvironment, string> = {
  desenvolvimento: "Desenvolvimento",
  homologacao: "Homologação",
  producao: "Produção",
};

export interface Bug {
  id: number;
  title: string;
  description: string;
  severity: Severity;
  priority: Priority;
  environment: BugEnvironment;
  assignee: string;
  evidence: string;
  status: BugStatus;
  created_at: string;
  updated_at: string;
}

export interface BugHistoryEntry {
  id: number;
  bug_id: number;
  action: "criacao" | "edicao" | "status";
  description: string;
  created_at: string;
}

export interface BugInput {
  title: string;
  description?: string;
  severity: Severity;
  priority: Priority;
  environment: BugEnvironment;
  assignee?: string;
  evidence?: string;
}
