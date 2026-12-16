import { NextResponse } from "next/server";
import { getPublicAppointmentByToken } from "@/lib/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const appointment = await getPublicAppointmentByToken(token);

  if (!appointment) {
    return NextResponse.json(
      { error: "Agendamento não encontrado." },
      { status: 404 }
    );
  }

  const exportPayload = {
    schema: "agendaflow.lgpd.export.v1",
    legal_basis: "LGPD Lei nº 13.709/2018 — Art. 18, II e V (Acesso e Portabilidade)",
    exported_at: new Date().toISOString(),
    data_subject: {
      name: appointment.customer_name,
      email: appointment.customer_email,
    },
    appointment: {
      id: appointment.id,
      organization: appointment.organization_name,
      service: appointment.service_name,
      duration_minutes: appointment.duration_minutes,
      starts_at_utc: appointment.starts_at,
      ends_at_utc: appointment.ends_at,
      timezone: appointment.organization_timezone,
      status: appointment.status,
      notes: appointment.notes,
    },
  };

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="dados-pessoais-lgpd-${appointment.id.slice(0, 8)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
