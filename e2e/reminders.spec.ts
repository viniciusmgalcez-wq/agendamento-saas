import { expect, test } from "@playwright/test";

test.describe("Fase 1 — Lembretes anti-no-show e confirmação em 1 clique", () => {
  test("permite agendar, confirmar presença pelo link do lembrete e cancelar", async ({
    page,
  }) => {
    // 1. Agendar um horário na organização pública de demonstração
    await page.goto("/agendar/clinica-aurora");
    const firstSlot = page.locator('[data-testid^="slot-option-"]').first();
    await expect(firstSlot).toBeVisible();
    await firstSlot.click();

    await page.getByLabel("Nome completo *").fill("Paciente Lembrete");
    await page.getByLabel("E-mail *").fill("paciente.lembrete@example.com");
    await page.getByTestId("lgpd-consent-checkbox").check();
    await page.getByTestId("confirm-booking-button").click();

    await expect(page.getByTestId("booking-confirmation")).toBeVisible();

    // 2. Extrai o token da reserva pela página de gerenciamento
    await page.getByTestId("manage-booking-link").click();
    await page.waitForURL("**/agendamento/**");
    const manageUrl = new URL(page.url());
    const token = manageUrl.pathname.split("/").pop() as string;
    expect(token).toBeTruthy();

    // 3. Confirma presença em 1 clique pelo link do e-mail (Route Handler GET)
    await page.goto(`/api/appointments/${token}/confirmar`);

    // 4. A página de gerenciamento mostra a confirmação de presença
    await page.waitForURL("**/agendamento/**?confirmado=1");
    await expect(page.getByTestId("attendance-confirmed-banner")).toBeVisible();

    // 5. Idempotência: abrir o link de novo continua bem-sucedido
    await page.goto(`/api/appointments/${token}/confirmar`);
    await page.waitForURL("**/agendamento/**?confirmado=1");
    await expect(page.getByTestId("attendance-confirmed-banner")).toBeVisible();

    // 6. Cancelar partindo da página do lembrete libera o horário
    await page.getByTestId("cancel-booking-button").click();
    await expect(page.getByText(/cancelad/i).first()).toBeVisible();

    // 7. Confirmar presença após cancelamento não deve funcionar
    await page.goto(`/api/appointments/${token}/confirmar`);
    await page.waitForURL("**/agendamento/**?confirmado=0");
    await expect(page.getByTestId("attendance-failed-banner")).toBeVisible();
  });

  test("endpoint do cron de lembretes responde conforme o ambiente", async ({
    request,
  }) => {
    // Em produção CRON_SECRET está configurado e a chamada sem o header
    // Authorization deve ser rejeitada com 401. Em modo local, sem o env,
    // o endpoint responde diretamente com JSON ok:true.
    const res = await request.get("/api/cron/reminders");

    if (res.status() === 401) {
      expect(res.status()).toBe(401);
    } else {
      expect(res.ok()).toBeTruthy();
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(typeof body.sent).toBe("number");
      expect(typeof body.failed).toBe("number");
    }
  });
});
