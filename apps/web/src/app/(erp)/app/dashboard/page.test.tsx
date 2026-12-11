import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/(erp)/app/dashboard/page";
import * as analyticsApi from "@/features/erp/analytics/api/queries";
import * as tenantSettingsApi from "@/features/erp/settings/api/queries";
import { PreferencesProvider } from "@/providers/preferences-provider";
import { useAuthStore } from "@/stores/auth.store";

const summary = {
  totalProducts: 0,
  totalOrders: 4,
  paidOrders: 2,
  completedOrders: 1,
  cancelledOrders: 0,
  totalPayments: 2,
  totalRevenue: 120,
  averageOrderValue: 30,
  pendingOrders: 1,
};

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <DashboardPage />
      </PreferencesProvider>
    </QueryClientProvider>,
  );
}

describe("dashboard reporting period", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.setState({
      accessToken: null,
      session: null,
      status: "unauthenticated",
    });
  });

  it("requests the default 30-day range and refetches all history without dates", async () => {
    const user = userEvent.setup();
    useAuthStore.setState({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: ["analytics.read", "business.read"],
      },
      status: "authenticated",
    });
    const summarySpy = vi.spyOn(analyticsApi, "getAnalyticsSummary").mockResolvedValue(summary);
    vi.spyOn(analyticsApi, "getTopProducts").mockResolvedValue({ items: [] });
    vi.spyOn(tenantSettingsApi, "getTenantSettings").mockResolvedValue({
      id: "tenant-1",
      name: "Test business",
      currencyCode: "USD",
    });

    renderDashboard();

    await screen.findByText("Total pendapatan");
    await waitFor(() => {
      expect(summarySpy).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({
          startDate: expect.any(String),
          endDate: expect.any(String),
        }),
      );
    });
    const defaultRange = summarySpy.mock.calls[0]?.[1];
    expect(defaultRange?.startDate).toBeTruthy();
    expect(new Date(defaultRange!.endDate!).getHours()).toBe(23);

    await user.selectOptions(screen.getByRole("combobox", { name: "Periode laporan" }), "all");
    await waitFor(() => {
      expect(summarySpy.mock.calls.at(-1)?.[1]).toEqual({});
    });
  });
});
