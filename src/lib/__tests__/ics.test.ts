import { describe, expect, it } from "vitest";
import { generateIcsContent } from "@/lib/ics";

describe("generateIcsContent", () => {
  it("generates a valid RFC 5545 VCALENDAR payload in UTC", () => {
    const ics = generateIcsContent({
      uid: "apt-123",
      summary: "Consulta Inicial — Clínica Aurora",
      description: "Cliente: Maria\nObservações: Trazer exames, jejum; 8h",
      location: "Clínica Aurora",
      startsAtUtc: "2026-12-21T13:00:00.000Z",
      endsAtUtc: "2026-12-21T14:00:00.000Z",
      attendeeEmail: "maria@example.com",
      attendeeName: "Maria Oliveira",
    });

    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("UID:apt-123@agendaflow.dev\r\n");
    expect(ics).toContain("DTSTART:20261221T130000Z\r\n");
    expect(ics).toContain("DTEND:20261221T140000Z\r\n");
    expect(ics).toContain("SUMMARY:Consulta Inicial — Clínica Aurora\r\n");
    expect(ics).toContain(
      "DESCRIPTION:Cliente: Maria\\nObservações: Trazer exames\\, jejum\\; 8h\r\n"
    );
    expect(ics).toContain("ATTENDEE;CN=Maria Oliveira:mailto:maria@example.com\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });
});
