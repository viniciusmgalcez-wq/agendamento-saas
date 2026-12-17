import { differenceInMilliseconds } from "date-fns";

/** Reminder windows that a due appointment may be claimed for. */
export type ReminderWindow = "h24" | "h2";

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
export function getDueReminders(
  _input: ReminderEligibilityInput
): ReminderWindow[] {
  // TODO(T-03): implement window/eligibility logic.
  return [];
}
