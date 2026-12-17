import { describe, expect, it } from "vitest";
import {
  DASHBOARD_TAB_IDS,
  DEFAULT_SIDEBAR_CONFIG,
  MAX_PINNED_ITEMS,
  computeSidebarBadges,
  moveSidebarItemWithinGroup,
  normalizeSidebarConfig,
  resolveActiveTab,
  resolveSidebarSections,
  toggleCollapsedGroup,
  toggleHiddenItem,
  togglePinnedItem,
} from "@/lib/sidebar";
import { sidebarConfigSchema } from "@/lib/validations";

describe("Dynamic Sidebar Configuration & Resolution", () => {
  it("normalizes partial/invalid sidebar configs safely and protects required tabs", () => {
    const normalized = normalizeSidebarConfig({
      collapsed: true,
      // @ts-expect-error testing invalid runtime input
      collapsedGroups: ["operation", "invalid-group", "operation"],
      // @ts-expect-error testing invalid runtime input and required tab hiding
      hiddenItems: ["appointments", "settings", "webhooks", "webhooks", "unknown"],
      // @ts-expect-error testing invalid runtime input
      itemOrder: ["services", "unknown", "services"],
      pinnedItems: [
        "webhooks", // hidden, must be stripped
        "appointments",
        "waitlist",
        "services",
        "availability",
        "overrides",
        "share", // exceeds MAX_PINNED_ITEMS
      ],
    });

    expect(normalized.collapsed).toBe(true);
    expect(normalized.collapsedGroups).toEqual(["operation"]);
    // Required tabs ("appointments", "settings") cannot be hidden
    expect(normalized.hiddenItems).toEqual(["webhooks"]);
    // Custom order preserved at front, missing canonical items appended automatically
    expect(normalized.itemOrder[0]).toBe("services");
    expect(normalized.itemOrder).toHaveLength(DASHBOARD_TAB_IDS.length);
    expect(new Set(normalized.itemOrder).size).toBe(DASHBOARD_TAB_IDS.length);
    // Hidden item stripped & max 5 pinned enforced
    expect(normalized.pinnedItems).toEqual([
      "appointments",
      "waitlist",
      "services",
      "availability",
      "overrides",
    ]);
    expect(normalized.pinnedItems.length).toBeLessThanOrEqual(MAX_PINNED_ITEMS);
  });

  it("validates sidebar payloads with Zod schema and rejects unknown values", () => {
    expect(
      sidebarConfigSchema.safeParse({
        collapsed: false,
        collapsedGroups: ["catalog"],
        hiddenItems: ["webhooks"],
        itemOrder: [...DASHBOARD_TAB_IDS],
        pinnedItems: ["appointments", "services"],
      }).success
    ).toBe(true);

    expect(
      sidebarConfigSchema.safeParse({
        collapsed: false,
        collapsedGroups: ["not_a_group"],
        hiddenItems: [],
        itemOrder: [],
        pinnedItems: [],
      }).success
    ).toBe(false);

    expect(
      sidebarConfigSchema.safeParse({
        collapsed: false,
        collapsedGroups: [],
        hiddenItems: [],
        itemOrder: [],
        pinnedItems: [
          "appointments",
          "waitlist",
          "staff",
          "services",
          "availability",
          "overrides",
        ],
      }).success
    ).toBe(false);
  });

  it("resolves active tab from URL searchParams and falls back safely for invalid or hidden tabs", () => {
    const config = normalizeSidebarConfig({ hiddenItems: ["webhooks"] });

    expect(resolveActiveTab("services", config)).toBe("services");
    expect(resolveActiveTab(["branding", "share"], config)).toBe("branding");
    expect(resolveActiveTab("webhooks", config)).toBe("appointments");
    expect(resolveActiveTab("nonexistent", config)).toBe("appointments");
    expect(resolveActiveTab(undefined, config)).toBe("appointments");
  });

  it("computes real-time dynamic badges and omits zero counts or past overrides", () => {
    const badges = computeSidebarBadges(
      {
        appointments: [
          { status: "confirmed" },
          { status: "confirmed" },
          { status: "cancelled" },
          { status: "completed" },
        ],
        waitlistEntries: [
          { status: "waiting" },
          { status: "notified" },
        ],
        staffMembers: [
          { active: true },
          { active: false },
        ],
        services: [
          { active: true },
          { active: true },
        ],
        availabilityOverrides: [
          { override_date: "2026-12-10" }, // past
          { override_date: "2026-12-16" }, // today
          { override_date: "2026-12-25" }, // future
        ],
        webhooks: [{ active: false }],
      },
      "2026-12-16T12:00:00.000Z"
    );

    expect(badges.appointments?.count).toBe(2);
    expect(badges.appointments?.tone).toBe("brand");
    expect(badges.waitlist?.count).toBe(1);
    expect(badges.waitlist?.tone).toBe("warning");
    expect(badges.staff?.count).toBe(1);
    expect(badges.services?.count).toBe(2);
    expect(badges.overrides?.count).toBe(2);
    expect(badges.webhooks).toBeUndefined();
  });

  it("shows PRO badge only on Free plan and supports accent-insensitive search with group auto-expand", () => {
    const config = normalizeSidebarConfig({
      collapsedGroups: ["customization"],
      hiddenItems: ["history"],
      pinnedItems: ["waitlist"],
    });

    const freeResolved = resolveSidebarSections({
      config,
      plan: "free",
    });

    expect(freeResolved.hiddenCount).toBe(1);
    expect(freeResolved.pinnedItems.map((i) => i.id)).toEqual(["waitlist"]);
    const customGroup = freeResolved.groups.find((g) => g.id === "customization");
    expect(customGroup?.collapsed).toBe(true);
    expect(customGroup?.items.some((i) => i.id === "history")).toBe(false);
    expect(
      customGroup?.items.find((i) => i.id === "branding")?.isProBadgeVisible
    ).toBe(true);

    const proResolved = resolveSidebarSections({
      config,
      plan: "pro",
    });
    const proCustomGroup = proResolved.groups.find((g) => g.id === "customization");
    expect(
      proCustomGroup?.items.find((i) => i.id === "branding")?.isProBadgeVisible
    ).toBe(false);

    // Search "aparencia" (no accent) matches "Aparência & Marca" and auto-expands customization group
    const searchResolved = resolveSidebarSections({
      config,
      plan: "free",
      searchQuery: "aparencia",
    });
    expect(searchResolved.hasActiveSearch).toBe(true);
    expect(searchResolved.groups).toHaveLength(1);
    expect(searchResolved.groups[0].id).toBe("customization");
    expect(searchResolved.groups[0].collapsed).toBe(false);
    expect(searchResolved.groups[0].items.map((i) => i.id)).toEqual(["branding"]);
  });

  it("toggles collapsed groups, hidden items, pinned favorites and reorders items within their group", () => {
    let config = DEFAULT_SIDEBAR_CONFIG;

    config = toggleCollapsedGroup(config, "catalog");
    expect(config.collapsedGroups).toEqual(["catalog"]);
    config = toggleCollapsedGroup(config, "catalog");
    expect(config.collapsedGroups).toEqual([]);

    // Pin then hide should automatically unpin
    config = togglePinnedItem(config, "webhooks");
    expect(config.pinnedItems).toEqual(["webhooks"]);
    config = toggleHiddenItem(config, "webhooks");
    expect(config.hiddenItems).toEqual(["webhooks"]);
    expect(config.pinnedItems).toEqual([]);

    // Cannot hide required item
    config = toggleHiddenItem(config, "appointments");
    expect(config.hiddenItems).not.toContain("appointments");

    // Reorder within group ("catalog": services, availability, overrides)
    const movedUp = moveSidebarItemWithinGroup(config.itemOrder, "overrides", "up");
    const catalogIds = movedUp.filter((id) =>
      ["services", "availability", "overrides"].includes(id)
    );
    expect(catalogIds).toEqual(["services", "overrides", "availability"]);

    // Boundary move is a no-op
    const movedPastTop = moveSidebarItemWithinGroup(movedUp, "services", "up");
    expect(movedPastTop).toEqual(movedUp);
  });
});
