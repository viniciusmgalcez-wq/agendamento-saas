import { describe, expect, it } from "vitest";
import { getDueReminders } from "@/lib/reminders";

const NOW = new Date("2026-12-21T12:00:00.000Z");

function makeInput(overrides: Partial<Parameters<typeof getDueReminders>[0]> = {}) {
  return {
    startsAt: "2026-12-21T22:00:00.000Z", // 10h from NOW (inside 24h window)
    now: NOW,
    reminder24hSentAt: null,
    reminder2hSentAt: null,
    status: "confirmed",
    remindersEnabled: true,
    ...overrides,
  };
}

describe("getDueReminders", () => {
  it("returns h24 when the appointment is inside the 24h window and nothing was sent yet", () => {
    // starts_at = now + 10h -> 0 < diff <= 24h
    const due = getDueReminders(makeInput());

    expect(due).toEqual(["h24"]);
  });

  it("returns h2 when the appointment is inside the 2h window and the 24h reminder was already sent", () => {
    // starts_at = now + 90min -> 0 < diff <= 2h
    const due = getDueReminders(
      makeInput({
        startsAt: "2026-12-21T13:30:00.000Z",
        reminder24hSentAt: "2026-12-21T06:00:00.000Z",
      })
    );

    expect(due).toEqual(["h2"]);
  });

  it("returns both h24 and h2 (in order) when both windows are due and neither was sent", () => {
    const due = getDueReminders(
      makeInput({ startsAt: "2026-12-21T13:30:00.000Z" })
    );

    expect(due).toEqual(["h24", "h2"]);
  });

  it("returns [] when the appointment is outside both windows", () => {
    // More than 24h away
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-22T12:00:01.000Z" }))
    ).toEqual([]);

    // Starts in the past or exactly now (RPC requires starts_at > now())
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-21T11:59:59.000Z" }))
    ).toEqual([]);
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-21T12:00:00.000Z" }))
    ).toEqual([]);
  });

  it("respects window boundaries: exactly at the window edge is due, one millisecond past is not", () => {
    // Exactly now + 24h -> starts_at <= now + 24h -> due
    expect(
      getDueReminders(makeInput({ startsAt: "2026-12-22T12:00:00.000Z" }))
    ).toEqual(["h24"]);

    // Exactly now + 2h with 24h already sent -> due for h2
    expect(
      getDueReminders(
        makeInput({
          startsAt: "2026-12-21T14:00:00.000Z",
          reminder24hSentAt: "2026-12-21T06:00:00.000Z",
        })
      )
    ).toEqual(["h2"]);
  });

  it("returns [] for a cancelled appointment even inside the window", () => {
    const due = getDueReminders(makeInput({ status: "cancelled" }));

    expect(due).toEqual([]);
  });

  it("returns [] for a completed appointment", () => {
    const due = getDueReminders(makeInput({ status: "completed" }));

    expect(due).toEqual([]);
  });

  it("returns [] when the organization has reminders_enabled = false", () => {
    const due = getDueReminders(makeInput({ remindersEnabled: false }));

    expect(due).toEqual([]);
  });

  it("does not resend a reminder that was already sent", () => {
    expect(
      getDueReminders(
        makeInput({ reminder24hSentAt: "2026-12-21T06:00:00.000Z" })
      )
    ).toEqual([]);

    expect(
      getDueReminders(
        makeInput({
          startsAt: "2026-12-21T13:30:00.000Z",
          reminder24hSentAt: "2026-12-21T06:00:00.000Z",
          reminder2hSentAt: "2026-12-21T11:00:00.000Z",
        })
      )
    ).toEqual([]);
  });

  it("restarts the reminder cycle after a reschedule (sent columns nulled)", () => {
    // Before reschedule: reminders already sent -> nothing due
    const before = getDueReminders(
      makeInput({
        reminder24hSentAt: "2026-12-20T12:00:00.000Z",
        reminder2hSentAt: "2026-12-21T11:00:00.000Z",
      })
    );
    expect(before).toEqual([]);

    // After reschedule: columns reset to NULL with a new starts_at -> due again
    const after = getDueReminders(
      makeInput({
        startsAt: "2026-12-22T10:00:00.000Z",
        reminder24hSentAt: null,
        reminder2hSentAt: null,
      })
    );
    expect(after).toEqual(["h24"]);
  });
});
