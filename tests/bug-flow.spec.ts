import { expect, test, type Page } from "@playwright/test";

interface NewBug {
  title: string;
  description?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  assignee?: string;
  evidence?: string;
}

async function createBugViaUi(page: Page, bug: NewBug): Promise<void> {
  await page.getByTestId("new-bug-button").click();
  await page.getByTestId("bug-title-input").fill(bug.title);
  if (bug.description) {
    await page.getByTestId("bug-description-input").fill(bug.description);
  }
  if (bug.severity) {
    await page.getByTestId("bug-severity-select").selectOption(bug.severity);
  }
  if (bug.priority) {
    await page.getByTestId("bug-priority-select").selectOption(bug.priority);
  }
  if (bug.environment) {
    await page.getByTestId("bug-environment-select").selectOption(bug.environment);
  }
  if (bug.assignee) {
    await page.getByTestId("bug-assignee-input").fill(bug.assignee);
  }
  if (bug.evidence) {
    await page.getByTestId("bug-evidence-input").fill(bug.evidence);
  }
  await page.getByTestId("save-bug-button").click();

  // Ao salvar, o detalhe do bug recém-criado é exibido.
  await expect(page.getByTestId("detail-panel")).toBeVisible();
  await expect(page.getByTestId("detail-title")).toContainText(bug.title);
}

test.describe("Fluxo completo de um bug", () => {
  test("abrir, corrigir, retestar e fechar um bug registrando o histórico", async ({ page }) => {
    const title = `Botão de login não responde ${Date.now()}`;

    await page.goto("/");
    await createBugViaUi(page, {
      title,
      description: "Ao clicar em Entrar, nada acontece e o console exibe erro 500.",
      severity: "alta",
      priority: "alta",
      environment: "producao",
      assignee: "Maria Silva",
      evidence: "Print: https://exemplo.com/prints/login.png",
    });

    // Bug nasce "Aberto", com o registro de criação no histórico.
    await expect(page.getByTestId("detail-status")).toHaveText("Aberto");
    await expect(page.getByTestId("detail-severity")).toHaveText("Alta");
    await expect(page.getByTestId("detail-assignee")).toHaveText("Maria Silva");
    await expect(page.getByTestId("history-item")).toHaveCount(1);
    await expect(page.getByTestId("history-list")).toContainText("Bug criado");

    // Aberto → Em correção
    await page.getByTestId("status-button-em_correcao").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Em correção");

    // Em correção → Retestar
    await page.getByTestId("status-button-retestar").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Retestar");

    // Retestar → Fechado
    await page.getByTestId("status-button-fechado").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Fechado");

    // Histórico completo: criação + 3 mudanças de status.
    await expect(page.getByTestId("history-item")).toHaveCount(4);
    const history = page.getByTestId("history-list");
    await expect(history).toContainText('Status alterado de "Aberto" para "Em correção"');
    await expect(history).toContainText('Status alterado de "Em correção" para "Retestar"');
    await expect(history).toContainText('Status alterado de "Retestar" para "Fechado"');

    // Bug fechado não oferece novas transições.
    await expect(page.getByTestId("status-buttons").locator("button")).toHaveCount(0);
  });

  test("bug reprovado no reteste volta para em correção", async ({ page }) => {
    const title = `Total do carrinho incorreto ${Date.now()}`;

    await page.goto("/");
    await createBugViaUi(page, { title, severity: "critica", environment: "homologacao" });

    await page.getByTestId("status-button-em_correcao").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Em correção");

    await page.getByTestId("status-button-retestar").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Retestar");

    // Reprovado no reteste: volta para correção em vez de fechar.
    await page.getByTestId("status-button-em_correcao").click();
    await expect(page.getByTestId("detail-status")).toHaveText("Em correção");
    await expect(page.getByTestId("history-list")).toContainText(
      'Status alterado de "Retestar" para "Em correção"',
    );
  });

  test("API rejeita transição de status inválida", async ({ request }) => {
    const created = await request.post("/api/bugs", {
      data: {
        title: `Transição inválida ${Date.now()}`,
        severity: "media",
        priority: "media",
        environment: "desenvolvimento",
      },
    });
    expect(created.ok()).toBeTruthy();
    const bug = await created.json();

    // De "aberto" não pode ir direto para "fechado".
    const invalid = await request.patch(`/api/bugs/${bug.id}/status`, {
      data: { status: "fechado" },
    });
    expect(invalid.status()).toBe(400);
    const body = await invalid.json();
    expect(body.error).toContain("Transição inválida");
  });
});
