import { expect, test } from "@playwright/test";

test.describe("Fase 2 — Fallback de sinal sem Stripe (pagar no local)", () => {
  test("agendamento com sinal em modo demo mostra aviso 'será pago no local' e permite cancelar", async ({
    page,
  }) => {
    // 0. Login demo em 1 clique (garante o Modo Demo local, sem Stripe)
    await page.goto("/login");
    await page.getByTestId("demo-login-button").click();
    await page.waitForURL("**/dashboard");

    // 1. Agenda pública da organização demo
    await page.goto("/agendar/clinica-aurora");
    await expect(
      page.getByRole("heading", { name: "Clínica Aurora" })
    ).toBeVisible();

    // 2. Serviço COM sinal (demo-store: "Consulta Inicial", deposit_cents 5000)
    const depositService = page
      .locator('[data-testid^="service-option-"]')
      .filter({ hasText: "Consulta Inicial" });
    await expect(depositService).toBeVisible();
    await expect(depositService.getByText(/Sinal:/)).toBeVisible();
    await depositService.click();

    const firstSlot = page.locator('[data-testid^="slot-option-"]').first();
    await expect(firstSlot).toBeVisible();
    await firstSlot.click();

    await page.getByLabel("Nome completo *").fill("Paciente Sinal");
    await page.getByLabel("E-mail *").fill("paciente.sinal@example.com");
    await page.getByTestId("lgpd-consent-checkbox").check();
    await page.getByTestId("confirm-booking-button").click();

    // 3. Confirmação + aviso do fallback: sinal será pago no local (T-05)
    await expect(page.getByTestId("booking-confirmation")).toBeVisible();
    const payOnSiteNotice = page.getByTestId("pay-on-site-notice");
    await expect(payOnSiteNotice).toBeVisible();
    await expect(payOnSiteNotice).toContainText("será pago");
    await expect(payOnSiteNotice).toContainText("no local");

    // 4. Cancelamento pelo link de gerenciamento — o fluxo não quebra
    await page.getByTestId("manage-booking-link").click();
    await page.waitForURL("**/agendamento/**");
    await page.getByTestId("cancel-booking-button").click();
    await expect(
      page.getByText(
        "Reserva cancelada. O horário foi liberado automaticamente na agenda."
      )
    ).toBeVisible();
    await expect(page.getByTestId("cancel-booking-button")).toBeHidden();
  });
});
