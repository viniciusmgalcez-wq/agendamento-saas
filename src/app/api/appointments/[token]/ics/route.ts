import { NextResponse } from "next/server";
import { getPublicAppointmentByToken } from "@/lib/queries";
import { generateIcsContent } from "@/lib/ics";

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

  const ics = generateIcsContent({
    uid: appointment.id,
    summary: `${appointment.service_name} — ${appointment.organization_name}`,
    description: appointment.notes
      ? `Cliente: ${appointment.customer_name}\nObservações: ${appointment.notes}`
      : `Agendamento confirmado com ${appointment.organization_name}.`,
    location: appointment.organization_name,
    startsAtUtc: appointment.starts_at,
    endsAtUtc: appointment.ends_at,
    attendeeEmail: appointment.customer_email,
    attendeeName: appointment.customer_name,
  });

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="agendamento-${appointment.id.slice(0, 8)}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
