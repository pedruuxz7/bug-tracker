const STATUS_LABELS = {
  aberto: "Aberto",
  em_correcao: "Em correção",
  retestar: "Retestar",
  fechado: "Fechado",
};

const SEVERITY_LABELS = { baixa: "Baixa", media: "Média", alta: "Alta", critica: "Crítica" };
const PRIORITY_LABELS = { baixa: "Baixa", media: "Média", alta: "Alta" };
const ENVIRONMENT_LABELS = {
  desenvolvimento: "Desenvolvimento",
  homologacao: "Homologação",
  producao: "Produção",
};

// Espelha as transições validadas na API (src/types.ts).
const STATUS_TRANSITIONS = {
  aberto: ["em_correcao"],
  em_correcao: ["retestar"],
  retestar: ["fechado", "em_correcao"],
  fechado: [],
};

const TRANSITION_LABELS = {
  em_correcao: "Iniciar correção",
  retestar: "Enviar para reteste",
  fechado: "Fechar bug",
};

let selectedBugId = null;
let editingBugId = null;

const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro ${response.status}`);
  }
  return data;
}

function currentFilters() {
  const params = new URLSearchParams();
  const q = $("search-input").value.trim();
  if (q) params.set("q", q);
  const fields = {
    status: $("filter-status").value,
    severity: $("filter-severity").value,
    priority: $("filter-priority").value,
    environment: $("filter-environment").value,
    assignee: $("filter-assignee").value,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value) params.set(key, value);
  }
  return params;
}

async function loadAssignees() {
  const assignees = await api("/api/assignees");
  const select = $("filter-assignee");
  const current = select.value;
  select.innerHTML = '<option value="">Responsável: todos</option>';
  for (const name of assignees) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  }
  select.value = current;
}

async function loadBugs() {
  const bugs = await api(`/api/bugs?${currentFilters().toString()}`);
  const list = $("bug-list");
  list.innerHTML = "";

  $("bug-count").textContent =
    bugs.length === 1 ? "1 bug encontrado" : `${bugs.length} bugs encontrados`;
  $("empty-state").hidden = bugs.length > 0;

  for (const bug of bugs) {
    const item = document.createElement("li");
    item.className = "bug-item" + (bug.id === selectedBugId ? " selected" : "");
    item.dataset.testid = "bug-item";
    item.dataset.bugId = String(bug.id);

    const title = document.createElement("p");
    title.className = "bug-item-title";
    title.textContent = `#${bug.id} ${bug.title}`;

    const meta = document.createElement("div");
    meta.className = "bug-item-meta";
    meta.innerHTML = `
      <span class="badge" data-status="${bug.status}">${STATUS_LABELS[bug.status]}</span>
      <span class="badge" data-severity="${bug.severity}">Severidade: ${SEVERITY_LABELS[bug.severity]}</span>
      <span>Prioridade: ${PRIORITY_LABELS[bug.priority]}</span>
      <span>${ENVIRONMENT_LABELS[bug.environment]}</span>
      <span>${bug.assignee ? `Responsável: ${bug.assignee}` : "Sem responsável"}</span>
    `;

    item.append(title, meta);
    item.addEventListener("click", () => selectBug(bug.id));
    list.appendChild(item);
  }
}

function formatDateTime(isoUtc) {
  // A API devolve as datas em UTC no formato "YYYY-MM-DD HH:MM:SS".
  const date = new Date(isoUtc.replace(" ", "T") + "Z");
  return date.toLocaleString("pt-BR");
}

async function selectBug(id) {
  selectedBugId = id;
  const bug = await api(`/api/bugs/${id}`);

  $("detail-panel").hidden = false;
  $("detail-title").textContent = `#${bug.id} ${bug.title}`;

  const statusBadge = $("detail-status");
  statusBadge.textContent = STATUS_LABELS[bug.status];
  statusBadge.dataset.status = bug.status;

  $("detail-description").textContent = bug.description || "(sem descrição)";
  $("detail-severity").textContent = SEVERITY_LABELS[bug.severity];
  $("detail-priority").textContent = PRIORITY_LABELS[bug.priority];
  $("detail-environment").textContent = ENVIRONMENT_LABELS[bug.environment];
  $("detail-assignee").textContent = bug.assignee || "(sem responsável)";
  $("detail-evidence").textContent = bug.evidence || "(sem evidências)";

  const buttons = $("status-buttons");
  buttons.innerHTML = "";
  const nextStatuses = STATUS_TRANSITIONS[bug.status];
  $("status-final").hidden = nextStatuses.length > 0;

  for (const next of nextStatuses) {
    const button = document.createElement("button");
    button.className = "btn btn-primary";
    button.dataset.testid = `status-button-${next}`;
    button.textContent =
      bug.status === "retestar" && next === "em_correcao"
        ? "Reprovado no reteste: voltar para correção"
        : TRANSITION_LABELS[next];
    button.addEventListener("click", () => changeStatus(bug.id, next));
    buttons.appendChild(button);
  }

  const historyList = $("history-list");
  historyList.innerHTML = "";
  for (const entry of bug.history) {
    const item = document.createElement("li");
    item.dataset.testid = "history-item";
    const time = document.createElement("time");
    time.textContent = formatDateTime(entry.created_at);
    const text = document.createElement("span");
    text.textContent = entry.description;
    item.append(time, text);
    historyList.appendChild(item);
  }

  await loadBugs(); // atualiza o destaque do item selecionado
}

async function changeStatus(id, status) {
  await api(`/api/bugs/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  await selectBug(id);
}

function openForm(bug = null) {
  editingBugId = bug ? bug.id : null;
  $("form-title").textContent = bug ? `Editar bug #${bug.id}` : "Novo bug";
  $("bug-title-input").value = bug?.title ?? "";
  $("bug-description-input").value = bug?.description ?? "";
  $("bug-severity-select").value = bug?.severity ?? "media";
  $("bug-priority-select").value = bug?.priority ?? "media";
  $("bug-environment-select").value = bug?.environment ?? "homologacao";
  $("bug-assignee-input").value = bug?.assignee ?? "";
  $("bug-evidence-input").value = bug?.evidence ?? "";
  $("form-error").hidden = true;
  $("form-modal").hidden = false;
  $("bug-title-input").focus();
}

function closeForm() {
  $("form-modal").hidden = true;
  editingBugId = null;
}

$("new-bug-button").addEventListener("click", () => openForm());
$("cancel-form").addEventListener("click", closeForm);

$("edit-bug-button").addEventListener("click", async () => {
  if (selectedBugId === null) return;
  const bug = await api(`/api/bugs/${selectedBugId}`);
  openForm(bug);
});

$("bug-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    title: $("bug-title-input").value,
    description: $("bug-description-input").value,
    severity: $("bug-severity-select").value,
    priority: $("bug-priority-select").value,
    environment: $("bug-environment-select").value,
    assignee: $("bug-assignee-input").value,
    evidence: $("bug-evidence-input").value,
  };

  try {
    const bug = editingBugId
      ? await api(`/api/bugs/${editingBugId}`, { method: "PATCH", body: JSON.stringify(payload) })
      : await api("/api/bugs", { method: "POST", body: JSON.stringify(payload) });
    closeForm();
    await loadAssignees();
    await selectBug(bug.id);
  } catch (error) {
    const errorBox = $("form-error");
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  }
});

let searchTimer;
$("search-input").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadBugs, 250);
});

for (const id of ["filter-status", "filter-severity", "filter-priority", "filter-environment", "filter-assignee"]) {
  $(id).addEventListener("change", loadBugs);
}

$("clear-filters").addEventListener("click", () => {
  $("search-input").value = "";
  for (const id of ["filter-status", "filter-severity", "filter-priority", "filter-environment", "filter-assignee"]) {
    $(id).value = "";
  }
  loadBugs();
});

loadAssignees().then(loadBugs);
