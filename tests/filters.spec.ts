import { expect, test } from "@playwright/test";

test.describe("Filtros e busca", () => {
  test("busca textual e filtros por severidade e responsável", async ({ page, request }) => {
    const suffix = Date.now();
    const loginTitle = `Falha no login SSO ${suffix}`;
    const reportTitle = `Relatório exporta vazio ${suffix}`;

    // Massa de dados criada pela API para o teste focar nos filtros da UI.
    for (const bug of [
      {
        title: loginTitle,
        description: "Usuários não conseguem autenticar via SSO.",
        severity: "critica",
        priority: "alta",
        environment: "producao",
        assignee: "Ana QA",
      },
      {
        title: reportTitle,
        description: "Exportação em CSV gera arquivo sem linhas.",
        severity: "baixa",
        priority: "baixa",
        environment: "homologacao",
        assignee: "Bruno Dev",
      },
    ]) {
      const response = await request.post("/api/bugs", { data: bug });
      expect(response.ok()).toBeTruthy();
    }

    await page.goto("/");

    const bugItems = page.getByTestId("bug-item");
    await expect(bugItems.filter({ hasText: loginTitle })).toBeVisible();
    await expect(bugItems.filter({ hasText: reportTitle })).toBeVisible();

    // Busca textual encontra só o bug do login.
    await page.getByTestId("search-input").fill("login SSO");
    await expect(bugItems.filter({ hasText: loginTitle })).toBeVisible();
    await expect(bugItems.filter({ hasText: reportTitle })).toHaveCount(0);

    // Limpar a busca e filtrar por severidade crítica.
    await page.getByTestId("search-input").fill("");
    await page.getByTestId("filter-severity").selectOption("critica");
    await expect(bugItems.filter({ hasText: loginTitle })).toBeVisible();
    await expect(bugItems.filter({ hasText: reportTitle })).toHaveCount(0);

    // Combinar com filtro de responsável que não bate: lista vazia.
    await page.getByTestId("filter-assignee").selectOption("Bruno Dev");
    await expect(page.getByTestId("empty-state")).toBeVisible();

    // Limpar filtros traz os dois de volta.
    await page.getByTestId("clear-filters").click();
    await expect(bugItems.filter({ hasText: loginTitle })).toBeVisible();
    await expect(bugItems.filter({ hasText: reportTitle })).toBeVisible();
  });
});
