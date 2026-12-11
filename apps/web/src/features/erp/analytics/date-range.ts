import type { AnalyticsQuery } from "@/features/erp/analytics/api/queries";

export type DashboardPeriod = "7d" | "30d" | "90d" | "custom" | "all";

export function getLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localDateBoundary(value: string, endOfDay: boolean): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const date = new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}

export function getDashboardDateRange(
  period: DashboardPeriod,
  now: Date = new Date(),
  customStart?: string,
  customEnd?: string,
): AnalyticsQuery | null {
  if (period === "all") return {};

  if (period === "custom") {
    if (!customStart || !customEnd || customStart > customEnd) return null;
    const startDate = localDateBoundary(customStart, false);
    const endDate = localDateBoundary(customEnd, true);
    return startDate && endDate ? { startDate, endDate } : null;
  }

  const dayCount = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(end);
  start.setDate(start.getDate() - dayCount + 1);
  const startDate = localDateBoundary(getLocalDateInputValue(start), false);
  const endDate = localDateBoundary(getLocalDateInputValue(end), true);

  if (!startDate || !endDate) return null;
  return {
    startDate,
    endDate,
  };
}
