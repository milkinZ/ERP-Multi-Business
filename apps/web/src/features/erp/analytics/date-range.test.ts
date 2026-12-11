import { describe, expect, it } from "vitest";
import {
  getDashboardDateRange,
  getLocalDateInputValue,
} from "@/features/erp/analytics/date-range";
import { analyticsKeys } from "@/features/erp/analytics/api/queries";

describe("dashboard date ranges", () => {
  it("uses the last 30 calendar days by default, including today", () => {
    const now = new Date(2026, 4, 15, 14, 30);
    const range = getDashboardDateRange("30d", now);

    expect(range?.startDate).toBeTruthy();
    expect(range?.endDate).toBeTruthy();
    expect(getLocalDateInputValue(new Date(range!.startDate!))).toBe("2026-04-16");
    expect(getLocalDateInputValue(new Date(range!.endDate!))).toBe("2026-05-15");
    expect(new Date(range!.endDate!).getHours()).toBe(23);
  });

  it("includes the full selected end date and rejects invalid custom ranges", () => {
    const range = getDashboardDateRange(
      "custom",
      new Date(2026, 4, 15),
      "2026-05-02",
      "2026-05-09",
    );

    expect(range?.startDate && getLocalDateInputValue(new Date(range.startDate))).toBe("2026-05-02");
    expect(range?.endDate && getLocalDateInputValue(new Date(range.endDate))).toBe("2026-05-09");
    expect(new Date(range!.endDate!).getHours()).toBe(23);
    expect(getDashboardDateRange("custom", new Date(), "2026-05-10", "2026-05-09")).toBeNull();
  });

  it("leaves dates unset for all history and separates filtered query keys", () => {
    expect(getDashboardDateRange("all")).toEqual({});
    expect(analyticsKeys.summary("tenant-1", { startDate: "2026-01-01" })).not.toEqual(
      analyticsKeys.summary("tenant-1", { startDate: "2026-02-01" }),
    );
    expect(analyticsKeys.topProducts("tenant-1", { endDate: "2026-01-31" })).not.toEqual(
      analyticsKeys.topProducts("tenant-1", { endDate: "2026-02-28" }),
    );
  });
});
