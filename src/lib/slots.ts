import { TZDate } from "@date-fns/tz";
import { addMinutes, format } from "date-fns";
import type {
  AvailabilityOverride,
  AvailabilityRule,
  BusySlot,
} from "@/types/database";

export interface AvailableSlot {
  /** ISO 8601 UTC timestamp (stored directly in PostgreSQL timestamptz) */
  startsAtUtc: string;
  /** ISO 8601 UTC timestamp (includes bufferMinutes when applicable) */
  endsAtUtc: string;
  /** Human-readable start time in the organization's timezone (e.g. "09:00") */
  label: string;
  /** Human-readable end time of the service itself (excluding buffer) */
  endLabel: string;
}

export interface CalculateSlotsInput {
  /** Target date in YYYY-MM-DD format (in organization timezone) */
  dateStr: string;
  /** IANA timezone of the organization (e.g. "America/Sao_Paulo") */
  timezone: string;
  /** Duration of the selected service in minutes */
  durationMinutes: number;
  /** Extra buffer minutes reserved after the service ends (defaults to 0) */
  bufferMinutes?: number;
  /** Organization weekly availability rules */
  availabilityRules: AvailabilityRule[];
  /** Optional date-specific overrides (full-day block or custom hours) */
  availabilityOverrides?: AvailabilityOverride[];
  /** Existing busy intervals returned by get_busy_slots RPC (UTC ISO strings) */
  busySlots: BusySlot[];
  /** Reference "now" timestamp (defaults to new Date(), injectable for deterministic tests) */
  now?: Date;
  /** Step interval in minutes between candidate start times (defaults to 30) */
  stepMinutes?: number;
  /** Minimum lead time in minutes from `now` (defaults to 30) */
  minLeadTimeMinutes?: number;
}

function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Computes free booking slots for a given date in the organization's timezone.
 * Precedence:
 *   1. Date-specific override (`availabilityOverrides` matching `dateStr`)
 *      - If `is_blocked === true`, returns [] immediately.
 *      - Otherwise uses override's `start_time` / `end_time`.
 *   2. Weekly availability rule (`availabilityRules` matching day_of_week).
 *
 * All interval math and overlap checks happen in UTC milliseconds, while
 * business hours and display labels respect the organization's IANA timezone.
 */
export function calculateAvailableSlots({
  dateStr,
  timezone,
  durationMinutes,
  bufferMinutes = 0,
  availabilityRules,
  availabilityOverrides = [],
  busySlots,
  now = new Date(),
  stepMinutes = 30,
  minLeadTimeMinutes = 30,
}: CalculateSlotsInput): AvailableSlot[] {
  if (durationMinutes <= 0 || stepMinutes <= 0 || bufferMinutes < 0) {
    return [];
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    return [];
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  let startTimeStr: string;
  let endTimeStr: string;
  let dayBreaks: Array<{ start_time: string; end_time: string }> = [];

  const override = availabilityOverrides.find((ov) => ov.override_date === dateStr);
  if (override) {
    if (override.is_blocked || !override.start_time || !override.end_time) {
      return [];
    }
    startTimeStr = override.start_time;
    endTimeStr = override.end_time;
  } else {
    const dayStartInTz = new TZDate(year, month, day, 0, 0, 0, timezone);
    const dayOfWeek = dayStartInTz.getDay();

    const rule = availabilityRules.find(
      (r) => r.day_of_week === dayOfWeek && r.enabled
    );
    if (!rule) {
      return [];
    }
    startTimeStr = rule.start_time;
    endTimeStr = rule.end_time;
    dayBreaks = rule.breaks ?? [];
  }

  const startTotalMinutes = parseTimeToMinutes(startTimeStr);
  const endTotalMinutes = parseTimeToMinutes(endTimeStr);

  if (endTotalMinutes <= startTotalMinutes) {
    return [];
  }

  const startHour = Math.floor(startTotalMinutes / 60);
  const startMin = startTotalMinutes % 60;
  const endHour = Math.floor(endTotalMinutes / 60);
  const endMin = endTotalMinutes % 60;

  const windowStart = new TZDate(year, month, day, startHour, startMin, 0, timezone);
  const windowEnd = new TZDate(year, month, day, endHour, endMin, 0, timezone);

  const windowEndMs = windowEnd.getTime();
  const minAllowedStartMs = addMinutes(now, minLeadTimeMinutes).getTime();

  const breakIntervals = dayBreaks
    .map((brk) => {
      const bStartMin = parseTimeToMinutes(brk.start_time);
      const bEndMin = parseTimeToMinutes(brk.end_time);
      if (Number.isNaN(bStartMin) || Number.isNaN(bEndMin) || bEndMin <= bStartMin) {
        return null;
      }
      const bStart = new TZDate(
        year,
        month,
        day,
        Math.floor(bStartMin / 60),
        bStartMin % 60,
        0,
        timezone
      );
      const bEnd = new TZDate(
        year,
        month,
        day,
        Math.floor(bEndMin / 60),
        bEndMin % 60,
        0,
        timezone
      );
      return { startMs: bStart.getTime(), endMs: bEnd.getTime() };
    })
    .filter((b): b is { startMs: number; endMs: number } => b !== null);

  const parsedBusy = [
    ...busySlots
      .map((slot) => ({
        startMs: new Date(slot.starts_at).getTime(),
        endMs: new Date(slot.ends_at).getTime(),
      }))
      .filter(
        (s) => !Number.isNaN(s.startMs) && !Number.isNaN(s.endMs) && s.endMs > s.startMs
      ),
    ...breakIntervals,
  ];

  const totalBlockMinutes = durationMinutes + bufferMinutes;
  const available: AvailableSlot[] = [];
  let cursor = windowStart;

  while (true) {
    const slotStartMs = cursor.getTime();
    const serviceEnd = new TZDate(addMinutes(cursor, durationMinutes).getTime(), timezone);
    const blockEndMs = addMinutes(cursor, totalBlockMinutes).getTime();

    // The service itself must fit within working hours
    if (serviceEnd.getTime() > windowEndMs) {
      break;
    }

    const isInFuture = slotStartMs >= minAllowedStartMs;
    const overlapsBusy = parsedBusy.some(
      (busy) => slotStartMs < busy.endMs && blockEndMs > busy.startMs
    );

    if (isInFuture && !overlapsBusy) {
      available.push({
        startsAtUtc: new Date(slotStartMs).toISOString(),
        endsAtUtc: new Date(blockEndMs).toISOString(),
        label: format(cursor, "HH:mm"),
        endLabel: format(serviceEnd, "HH:mm"),
      });
    }

    cursor = new TZDate(addMinutes(cursor, stepMinutes).getTime(), timezone);
  }

  return available;
}

/**
 * Returns the UTC day boundaries [fromIso, toIso] for a YYYY-MM-DD date in an IANA timezone.
 */
export function getDayUtcRange(
  dateStr: string,
  timezone: string
): { from: string; to: string } {
  const [year, month, day] = dateStr.split("-").map(Number);
  const start = new TZDate(year, month - 1, day, 0, 0, 0, timezone);
  const end = new TZDate(year, month - 1, day + 1, 0, 0, 0, timezone);
  return {
    from: new Date(start.getTime()).toISOString(),
    to: new Date(end.getTime()).toISOString(),
  };
}

/**
 * Formats a UTC ISO timestamp in the organization's timezone.
 */
export function formatInTimezone(
  utcIso: string,
  timezone: string,
  pattern = "dd/MM/yyyy 'às' HH:mm"
): string {
  const zoned = new TZDate(new Date(utcIso).getTime(), timezone);
  return format(zoned, pattern);
}
