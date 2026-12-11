import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getWarehouse,
  getWarehouseAnalytics,
  getWarehouseStocks,
  getWarehouseValuation,
} from "@/features/erp/warehouses/api/queries";
import { getInventoryHistory } from "@/features/erp/inventory/api/queries";
import WarehouseDetailPage from "./page";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ warehouseId: "warehouse-1" }),
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: [
          "warehouse.read",
          "warehouse.update",
          "warehouse.delete",
          "inventory.read",
          "analytics.read",
        ],
      },
    }),
}));

vi.mock("@/features/erp/warehouses/components/warehouse-form", () => ({
  WarehouseForm: () => <div>Warehouse edit form</div>,
}));

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return {
    ...actual,
    getWarehouse: vi.fn(),
    getWarehouseAnalytics: vi.fn(),
    getWarehouseStocks: vi.fn(),
    getWarehouseValuation: vi.fn(),
    removeWarehouse: vi.fn(),
    updateWarehouse: vi.fn(),
  };
});

vi.mock("@/features/erp/inventory/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/inventory/api/queries")
    >();
  return { ...actual, getInventoryHistory: vi.fn() };
});

describe("Warehouse detail page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getWarehouse).mockResolvedValue({
      id: "warehouse-1",
      tenantId: "tenant-1",
      name: "Main warehouse",
      code: "WH-001",
      outletId: null,
      isActive: true,
      createdAt: "2026-03-10T09:00:00.000Z",
    });
    vi.mocked(getWarehouseAnalytics).mockResolvedValue({
      stockItemCount: 1,
      quantitiesByUnit: [{ unit: "kg", quantity: 4 }],
      movementCount: 2,
      lastMovementAt: "2026-03-10T09:00:00.000Z",
      movementsByType: [{ type: "STOCK_IN", count: 2 }],
    });
    vi.mocked(getWarehouseStocks).mockResolvedValue({
      data: [
        {
          inventoryItemId: "item-1",
          code: "COFFEE",
          name: "Coffee beans",
          type: "INGREDIENT",
          unit: "kg",
          quantity: 4,
          updatedAt: "2026-03-10T09:00:00.000Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(getWarehouseValuation).mockResolvedValue({
      currencyCode: "IDR",
      status: "VALUED",
      stockItemCount: 1,
      valuedItemCount: 1,
      unvaluedItemCount: 0,
      totalValue: "24000",
      items: [
        {
          inventoryItemId: "item-1",
          code: "COFFEE",
          name: "Coffee beans",
          quantity: 4,
          unit: "kg",
          valuationMethod: "STANDARD_COST",
          inventoryValue: "24000",
        },
      ],
    });
    vi.mocked(getInventoryHistory).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("renders warehouse insights, stock links, and available operations", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <WarehouseDetailPage />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "Main warehouse" }),
    ).toBeTruthy();
    expect(screen.getByText("Stock by unit")).toBeTruthy();
    expect(screen.getByText("Value by item")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit warehouse" }).getAttribute("href"),
    ).toBe("/app/warehouses/warehouse-1/edit");
    expect(
      screen.getByRole("link", { name: "Transfers" }).getAttribute("href"),
    ).toBe("/app/inventory/transfers");
    expect(
      screen
        .getAllByRole("link", { name: "Coffee beans" })
        .every((link) => link.getAttribute("href") === "/app/inventory/item-1"),
    ).toBe(true);
    expect(getWarehouseAnalytics).toHaveBeenCalledWith(
      "test-token",
      "warehouse-1",
    );
    expect(getWarehouseValuation).toHaveBeenCalledWith(
      "test-token",
      "warehouse-1",
    );
  });
});
