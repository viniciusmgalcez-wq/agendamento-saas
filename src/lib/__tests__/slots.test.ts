import { describe, expect, it } from "vitest";
import {
  calculateAvailableSlots,
  formatInTimezone,
  getDayUtcRange,
} from "@/lib/slots";
import type {
  AvailabilityOverride,
  AvailabilityRule,
  BusySlot,
} from "@/types/database";

const MON_TO_FRI_RULES: AvailabilityRule[] = [
  { day_of_week: 0, start_time: "09:00", end_time: "12:00", enabled: false },
  { day_of_week: 1, start_time: "09:00", end_time: "12:00", enabled: true },
  { day_of_week: 2, start_time: "09:00", end_time: "12:00", enabled: true },
  { day_of_week: 3, start_time: "09:00", end_time: "12:00", enabled: true },
  { day_of_week: 4, start_time: "09:00", end_time: "12:00", enabled: true },
  { day_of_week: 5, start_time: "09:00", end_time: "12:00", enabled: true },
  { day_of_week: 6, start_time: "09:00", end_time: "12:00", enabled: false },
];

describe("calculateAvailableSlots", () => {
  it("generates slots in UTC while respecting organization timezone (America/Sao_Paulo = UTC-3)", () => {
    // 2026-12-21 is a Monday
    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 60,
      availabilityRules: MON_TO_FRI_RULES,
      busySlots: [],
      now: new Date("2026-12-20T12:00:00.000Z"),
      stepMinutes: 30,
    });

    expect(slots.map((s) => s.label)).toEqual([
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
    ]);

    // 09:00 BRT = 12:00 UTC
    expect(slots[0].startsAtUtc).toBe("2026-12-21T12:00:00.000Z");
    expect(slots[0].endsAtUtc).toBe("2026-12-21T13:00:00.000Z");
  });

  it("filters out any slot that overlaps an existing busy interval", () => {
    const busySlots: BusySlot[] = [
      {
        starts_at: "2026-12-21T13:00:00.000Z", // 10:00 BRT
        ends_at: "2026-12-21T14:00:00.000Z", // 11:00 BRT
      },
    ];

    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 60,
      availabilityRules: MON_TO_FRI_RULES,
      busySlots,
      now: new Date("2026-12-20T12:00:00.000Z"),
      stepMinutes: 30,
    });

    expect(slots.map((s) => s.label)).toEqual(["09:00", "11:00"]);
  });

  it("accounts for service bufferMinutes when checking conflicts", () => {
    // Existing booking 10:00-11:00 BRT (13:00Z-14:00Z)
    const busySlots: BusySlot[] = [
      {
        starts_at: "2026-12-21T13:00:00.000Z",
        ends_at: "2026-12-21T14:00:00.000Z",
      },
    ];

    // 60m service + 15m buffer:
    // 09:00 slot needs 09:00..10:15 -> overlaps 10:00..11:00 -> BLOCKED!
    // 11:00 slot needs 11:00..12:15 (service ends 12:00 within window) -> FREE!
    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 60,
      bufferMinutes: 15,
      availabilityRules: MON_TO_FRI_RULES,
      busySlots,
      now: new Date("2026-12-20T12:00:00.000Z"),
      stepMinutes: 30,
    });

    expect(slots.map((s) => s.label)).toEqual(["11:00"]);
    expect(slots[0].endsAtUtc).toBe("2026-12-21T15:15:00.000Z");
  });

  it("blocks entire day when a full-day availability override is active", () => {
    const overrides: AvailabilityOverride[] = [
      {
        id: "ov-1",
        override_date: "2026-12-21",
        is_blocked: true,
        start_time: null,
        end_time: null,
        reason: "Feriado",
      },
    ];

    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 30,
      availabilityRules: MON_TO_FRI_RULES,
      availabilityOverrides: overrides,
      busySlots: [],
      now: new Date("2026-12-20T12:00:00.000Z"),
    });

    expect(slots).toEqual([]);
  });

  it("uses custom hours when a non-blocked override exists (even on Sunday)", () => {
    // 2026-12-20 is Sunday (normally disabled), opened specially 10:00-11:00
    const overrides: AvailabilityOverride[] = [
      {
        id: "ov-2",
        override_date: "2026-12-20",
        is_blocked: false,
        start_time: "10:00",
        end_time: "11:00",
        reason: "Plantão especial",
      },
    ];

    const slots = calculateAvailableSlots({
      dateStr: "2026-12-20",
      timezone: "America/Sao_Paulo",
      durationMinutes: 30,
      availabilityRules: MON_TO_FRI_RULES,
      availabilityOverrides: overrides,
      busySlots: [],
      now: new Date("2026-12-19T12:00:00.000Z"),
      stepMinutes: 30,
    });

    expect(slots.map((s) => s.label)).toEqual(["10:00", "10:30"]);
  });

  it("returns empty array for disabled days of week", () => {
    const slots = calculateAvailableSlots({
      dateStr: "2026-12-20",
      timezone: "America/Sao_Paulo",
      durationMinutes: 30,
      availabilityRules: MON_TO_FRI_RULES,
      busySlots: [],
      now: new Date("2026-12-19T12:00:00.000Z"),
    });

    expect(slots).toEqual([]);
  });

  it("excludes slots overlapping daily breaks (lunch and custom pauses)", () => {
    const rulesWithBreaks: AvailabilityRule[] = [
      {
        day_of_week: 1,
        start_time: "09:00",
        end_time: "15:00",
        enabled: true,
        breaks: [
          { label: "Almoço", start_time: "12:00", end_time: "13:00" },
          { label: "Café", start_time: "10:30", end_time: "11:00" },
        ],
      },
    ];

    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 60,
      availabilityRules: rulesWithBreaks,
      busySlots: [],
      now: new Date("2026-12-20T12:00:00.000Z"),
      stepMinutes: 30,
    });

    // 09:00-10:00 -> FREE
    // 09:30-10:30 -> FREE (touches 10:30 coffee)
    // 10:00..10:30 -> BLOCKED by Café (10:30-11:00)
    // 11:00-12:00 -> FREE (touches 12:00 lunch)
    // 11:30..12:30 -> BLOCKED by Almoço (12:00-13:00)
    // 13:00-14:00, 13:30-14:30, 14:00-15:00 -> FREE
    expect(slots.map((s) => s.label)).toEqual([
      "09:00",
      "09:30",
      "11:00",
      "13:00",
      "13:30",
      "14:00",
    ]);
  });

  it("enforces minimum lead time relative to now", () => {
    const slots = calculateAvailableSlots({
      dateStr: "2026-12-21",
      timezone: "America/Sao_Paulo",
      durationMinutes: 30,
      availabilityRules: MON_TO_FRI_RULES,
      busySlots: [],
      now: new Date("2026-12-21T12:15:00.000Z"),
      stepMinutes: 30,
      minLeadTimeMinutes: 30,
    });

    expect(slots.map((s) => s.label)).toEqual(["10:00", "10:30", "11:00", "11:30"]);
  });
});

describe("timezone helpers", () => {
  it("computes exact UTC day boundaries for America/Sao_Paulo", () => {
    const range = getDayUtcRange("2026-12-21", "America/Sao_Paulo");
    expect(range.from).toBe("2026-12-21T03:00:00.000Z");
    expect(range.to).toBe("2026-12-22T03:00:00.000Z");
  });

  it("formats UTC timestamp in target timezone", () => {
    const formatted = formatInTimezone(
      "2026-12-21T13:30:00.000Z",
      "America/Sao_Paulo"
    );
    expect(formatted).toBe("21/12/2026 às 10:30");
  });
});
