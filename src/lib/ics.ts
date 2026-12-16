/**
 * RFC 5545 iCalendar (.ics) generator for confirmed appointments.
 * Uses UTC timestamps (Z suffix) so Google Calendar, Apple Calendar and Outlook
 * automatically convert to the attendee's local device timezone.
 */

export interface IcsEventInput {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  startsAtUtc: string;
  endsAtUtc: string;
  organizerName?: string;
  attendeeEmail?: string;
  attendeeName?: string;
}

function formatIcsUtc(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function generateIcsContent(event: IcsEventInput): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AgendaFlow//Multi-Tenant Scheduling SaaS//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(event.uid)}@agendaflow.dev`,
    `DTSTAMP:${formatIcsUtc(new Date().toISOString())}`,
    `DTSTART:${formatIcsUtc(event.startsAtUtc)}`,
    `DTEND:${formatIcsUtc(event.endsAtUtc)}`,
    `SUMMARY:${escapeIcsText(event.summary)}`,
  ];

  if (event.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }

  if (event.location) {
    lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  }

  if (event.attendeeEmail) {
    const cn = event.attendeeName
      ? `;CN=${escapeIcsText(event.attendeeName)}`
      : "";
    lines.push(`ATTENDEE${cn}:mailto:${event.attendeeEmail}`);
  }

  lines.push("STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR");

  return lines.join("\r\n") + "\r\n";
}
