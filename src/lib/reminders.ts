import { differenceInMilliseconds } from "date-fns";

/** Reminder windows that a due appointment may be claimed for. */
export type ReminderWindow = "h24" | "h2";

/** Reminder windows in milliseconds, matching the RPC windows. */
const WINDOW_MS: Record<ReminderWindow, number> = {
  h24: 24 * 60 * 60 * 1000,
  h2: 2 * 60 * 60 * 1000,
};

export interface ReminderEligibilityInput {
  /** Appointment start timestamp (ISO 8601 UTC, as stored in timestamptz). */
  startsAt: string;
  /** Reference "now" timestamp (injectable for deterministic tests). */
  now: Date;
  /** Timestamp of the already-sent 24h reminder (null when not sent yet). */
  reminder24hSentAt: string | null;
  /** Timestamp of the already-sent 2h reminder (null when not sent yet). */
  reminder2hSentAt: string | null;
  /** Appointment status (only "confirmed" appointments get reminders). */
  status: string;
  /** Organization-level toggle for the reminder feature. */
  remindersEnabled: boolean;
}

/**
 * Returns which reminder windows are currently due for an appointment.
 *
 * Mirrors the exact rules implemented by the `claim_due_reminders` RPC
 * (migration 12): an appointment is due for a window when it is confirmed,
 * the organization has reminders enabled, the reminder for that window has
 * not been sent yet, and `starts_at` lies in the window
 * `(now, now + window]` — 24h for "h24", 2h for "h2".
 */
export function getDueReminders({
  startsAt,
  now,
  reminder24hSentAt,
  reminder2hSentAt,
  status,
  remindersEnabled,
}: ReminderEligibilityInput): ReminderWindow[] {
  // Organization-level toggle: disabled means no reminders at all.
  if (!remindersEnabled) {
    return [];
  }

  // Only confirmed appointments receive reminders.
  if (status !== "confirmed") {
    return [];
  }

  const startsAtMs = new Date(startsAt).getTime();
  if (Number.isNaN(startsAtMs)) {
    return [];
  }

  // Same window as the RPC: starts_at > now() AND starts_at <= now() + window.
  const diffMs = differenceInMilliseconds(startsAtMs, now.getTime());

  const due: ReminderWindow[] = [];
  for (const window of ["h24", "h2"] as ReminderWindow[]) {
    const alreadySent =
      window === "h24" ? reminder24hSentAt !== null : reminder2hSentAt !== null;
    if (alreadySent) {
      continue;
    }
    if (diffMs > 0 && diffMs <= WINDOW_MS[window]) {
      due.push(window);
    }
  }
  return due;
}
