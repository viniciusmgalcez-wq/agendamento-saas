import { expect, test } from "@playwright/test";

test.describe("Fluxo E2E de Agendamento, Autoatendimento e Login Demo", () => {
  test("permite agendar um horário e depois cancelar via link seguro /agendamento/[token]", async ({
    page,
  }) => {
    await page.goto("/agendar/clinica-aurora");

    await expect(
      page.getByRole("heading", { name: "Clínica Aurora" })
    ).toBeVisible();

    const firstSlot = page.locator('[data-testid^="slot-option-"]').first();
    await expect(firstSlot).toBeVisible();
    await firstSlot.click();

    await page.getByLabel("Nome completo *").fill("Carlos Eduardo");
    await page.getByLabel("E-mail *").fill("carlos.eduardo@example.com");
    await page.getByLabel("WhatsApp / Telefone").fill("(11) 99999-8888");
    await page.getByTestId("lgpd-consent-checkbox").check();

    await page.getByTestId("confirm-booking-button").click();

    await expect(page.getByTestId("booking-confirmation")).toBeVisible();
    await expect(page.getByText("Agendamento confirmado!")).toBeVisible();

    // Abre página de autoatendimento e cancela a reserva
    await page.getByTestId("manage-booking-link").click();
    await page.waitForURL("**/agendamento/**");
    await page.getByTestId("cancel-booking-button").click();
    await expect(
      page.getByText("Reserva cancelada. O horário foi liberado automaticamente na agenda.")
    ).toBeVisible();
  });

  test("permite login em 1 clique no modo Demo e exibe KPIs e abas do painel", async ({
    page,
  }) => {
    await page.goto("/login");

    await page.getByTestId("demo-login-button").click();

    await page.waitForURL("**/dashboard");
    // Identidade da organização no menu lateral (o <p> só existe com a
    // sidebar expandida; o link existe sempre, via alt/title).
    await expect(
      page.getByRole("link", { name: "Clínica Aurora" })
    ).toBeVisible();
    await expect(page.getByText("Receita estimada")).toBeVisible();
    await expect(page.getByText("Bloqueios / Feriados")).toBeVisible();

    // Testa alternância de tema claro/escuro (o tema inicial pode já ser escuro)
    const themeToggle = page.getByTestId("theme-toggle");
    await expect(themeToggle).toBeVisible();
    const wasDark = await page
      .locator("html")
      .evaluate((el) => el.classList.contains("dark"));
    await themeToggle.click();
    if (wasDark) {
      await expect(page.locator("html")).not.toHaveClass(/dark/);
    } else {
      await expect(page.locator("html")).toHaveClass(/dark/);
    }

    // Testa diálogo de confirmação de exclusão de conta (com proteção da conta demo)
    await page
      .getByRole("tab", { name: "Configurações & Plano" })
      .click();
    await page.getByTestId("open-delete-account-button").click();
    await expect(page.getByTestId("delete-account-dialog")).toBeVisible();
    await expect(page.getByTestId("confirm-delete-account-button")).toBeDisabled();
    await page.getByTestId("delete-account-confirm-input").fill("EXCLUIR");
    await page.getByTestId("delete-account-checkbox").check();
    await expect(page.getByTestId("confirm-delete-account-button")).toBeEnabled();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByTestId("delete-account-dialog")).toBeHidden();

    // Verifica botão "Sair" no topo do painel, na página inicial e faz logout
    await expect(page.getByTestId("sign-out-button")).toBeVisible();
    await page.goto("/");
    await expect(page.getByTestId("sign-out-button")).toBeVisible();
    await page.getByTestId("sign-out-button").click();
    await page.waitForURL("**/login");
  });
});
