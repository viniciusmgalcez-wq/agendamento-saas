import { Resend } from "resend";
import { getAppUrl, isResendConfigured } from "@/lib/env";
import { escapeHtml } from "@/lib/security";
import { formatInTimezone } from "@/lib/slots";

interface BookingConfirmationEmailParams {
  to: string;
  customerName: string;
  organizationName: string;
  serviceName: string;
  startsAtUtc: string;
  timezone: string;
  cancellationToken: string;
}

export async function sendBookingConfirmationEmail(
  params: BookingConfirmationEmailParams
): Promise<{ sent: boolean; skipped?: boolean }> {
  const formattedDate = formatInTimezone(
    params.startsAtUtc,
    params.timezone,
    "dd/MM/yyyy 'às' HH:mm"
  );

  const appUrl = getAppUrl();
  const manageUrl = `${appUrl}/agendamento/${params.cancellationToken}`;
  const icsUrl = `${appUrl}/api/appointments/${params.cancellationToken}/ics`;

  if (!isResendConfigured()) {
    console.info(
      `[Resend skipped - no API key] Confirmation for ${params.to}: ${params.serviceName} @ ${formattedDate} (${params.timezone}) | Manage: ${manageUrl}`
    );
    return { sent: false, skipped: true };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const from =
    process.env.RESEND_FROM_EMAIL || "AgendaFlow <onboarding@resend.dev>";

  const safeCustomer = escapeHtml(params.customerName);
  const safeOrg = escapeHtml(params.organizationName);
  const safeService = escapeHtml(params.serviceName);

  const { error } = await resend.emails.send({
    from,
    to: params.to,
    subject: `Agendamento confirmado: ${params.serviceName} — ${params.organizationName}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; font-size: 20px;">Agendamento confirmado!</h2>
        <p style="margin: 0 0 16px; color: #475569;">Olá, <strong>${safeCustomer}</strong>.</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 20px;">
          <p style="margin: 0 0 8px;"><strong>Organização:</strong> ${safeOrg}</p>
          <p style="margin: 0 0 8px;"><strong>Serviço:</strong> ${safeService}</p>
          <p style="margin: 0;"><strong>Data e horário:</strong> ${formattedDate} (${escapeHtml(params.timezone)})</p>
        </div>
        <div style="margin-bottom: 20px;">
          <a href="${icsUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; margin-right: 8px;">
            Adicionar ao Calendário (.ics)
          </a>
          <a href="${manageUrl}" style="display: inline-block; background: #f1f5f9; color: #0f172a; text-decoration: none; padding: 10px 16px; border-radius: 8px; font-size: 14px; font-weight: 500;">
            Gerenciar / Cancelar
          </a>
        </div>
        <p style="margin: 0; font-size: 13px; color: #64748b;">
          Este link é exclusivo para a sua reserva. Caso precise cancelar, o horário será liberado automaticamente.
        </p>
      </div>
    `,
  });

  if (error) {
    console.error("[Resend] Failed to send confirmation email:", error);
    return { sent: false };
  }

  return { sent: true };
}

interface WaitlistOpeningEmailParams {
  to: string;
  customerName: string;
  organizationName: string;
  organizationSlug: string;
  serviceName: string;
  preferredDate: string;
}

export async function sendWaitlistOpeningEmail(
  params: WaitlistOpeningEmailParams
): Promise<{ sent: boolean; skipped?: boolean }> {
  const appUrl = getAppUrl();
  const bookingUrl = `${appUrl}/agendar/${params.organizationSlug}`;
  const formattedDate = params.preferredDate.split("-").reverse().join("/");

  if (!isResendConfigured()) {
    console.info(
      `[Resend skipped - no API key] Waitlist opening for ${params.to}: ${params.serviceName} on ${formattedDate} | Book: ${bookingUrl}`
    );
    return { sent: false, skipped: true };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const from =
    process.env.RESEND_FROM_EMAIL || "AgendaFlow <onboarding@resend.dev>";

  const { error } = await resend.emails.send({
    from,
    to: params.to,
    subject: `Vaga liberada em ${formattedDate} — ${params.organizationName}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; font-size: 20px;">Uma vaga acabou de abrir!</h2>
        <p style="margin: 0 0 16px; color: #475569;">Olá, <strong>${params.customerName}</strong>.</p>
        <p style="margin: 0 0 16px; color: #475569;">
          Houve um cancelamento em <strong>${formattedDate}</strong> na <strong>${params.organizationName}</strong>
          para o serviço <strong>${params.serviceName}</strong>.
        </p>
        <a href="${bookingUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; padding: 12px 18px; border-radius: 8px; font-size: 14px; font-weight: 600;">
          Garantir horário agora
        </a>
      </div>
    `,
  });

  if (error) {
    console.error("[Resend] Failed to send waitlist email:", error);
    return { sent: false };
  }

  return { sent: true };
}

interface BookingReminderEmailParams {
  to: string;
  customerName: string;
  organizationName: string;
  serviceName: string;
  startsAtUtc: string;
  timezone: string;
  cancellationToken: string;
}

export async function sendBookingReminderEmail(
  params: BookingReminderEmailParams
): Promise<{ sent: boolean; skipped?: boolean }> {
  const formattedDate = formatInTimezone(
    params.startsAtUtc,
    params.timezone,
    "dd/MM/yyyy 'às' HH:mm"
  );
  const appUrl = getAppUrl();
  const manageUrl = `${appUrl}/agendamento/${params.cancellationToken}`;
  const confirmUrl = `${appUrl}/api/appointments/${params.cancellationToken}/confirmar`;

  if (!isResendConfigured()) {
    console.info(
      `[Resend skipped - no API key] 24h Reminder for ${params.to}: ${params.serviceName} @ ${formattedDate} (${params.timezone}) | Confirm: ${confirmUrl} | Manage: ${manageUrl}`
    );
    return { sent: false, skipped: true };
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const from =
    process.env.RESEND_FROM_EMAIL || "AgendaFlow <onboarding@resend.dev>";

  const safeCustomer = escapeHtml(params.customerName);
  const safeOrg = escapeHtml(params.organizationName);
  const safeService = escapeHtml(params.serviceName);

  const { error } = await resend.emails.send({
    from,
    to: params.to,
    subject: `Lembrete: ${params.serviceName} — ${formattedDate} (${params.organizationName})`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; font-size: 20px;">Lembrete do seu agendamento</h2>
        <p style="margin: 0 0 16px; color: #475569;">
          Olá, <strong>${safeCustomer}</strong>. Seu horário de <strong>${safeService}</strong> na
          <strong>${safeOrg}</strong> está chegando: <strong>${formattedDate}</strong> (${escapeHtml(params.timezone)}).
          Confirme sua presença com um clique ou cancele se não puder ir.
        </p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 20px;">
          <p style="margin: 0 0 8px;"><strong>Local:</strong> ${safeOrg}</p>
          <p style="margin: 0 0 8px;"><strong>Serviço:</strong> ${safeService}</p>
          <p style="margin: 0;"><strong>Quando:</strong> ${formattedDate} (${escapeHtml(params.timezone)})</p>
        </div>
        <div style="margin-bottom: 10px;">
          <a href="${confirmUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; padding: 12px 18px; border-radius: 8px; font-size: 14px; font-weight: 600;">
            Vou comparecer
          </a>
        </div>
        <div>
          <a href="${manageUrl}" style="display: inline-block; background: #f1f5f9; color: #0f172a; text-decoration: none; padding: 12px 18px; border-radius: 8px; font-size: 14px; font-weight: 500;">
            Cancelar ou reagendar
          </a>
        </div>
        <p style="margin: 20px 0 0; font-size: 13px; color: #64748b;">
          Este link é exclusivo para a sua reserva. Se você confirmar e precisar mudar depois, use o segundo botão.
        </p>
      </div>
    `,
  });

  if (error) {
    console.error("[Resend] Failed to send reminder email:", error);
    return { sent: false };
  }

  return { sent: true };
}
