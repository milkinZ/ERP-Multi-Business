import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAllInventoryItems,
  getWarehouseTransfers,
} from "@/features/erp/inventory/api/queries";
import { WarehouseTransferWorkspace } from "./warehouse-transfer-workspace";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        outletId: null,
        permissions: ["inventory.read", "inventory.adjust"],
      },
    }),
}));

vi.mock("@/features/erp/inventory/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/inventory/api/queries")
    >();
  return {
    ...actual,
    getAllInventoryItems: vi.fn(),
    getWarehouseTransfers: vi.fn(),
  };
});

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return { ...actual, getWarehouses: vi.fn() };
});

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WarehouseTransferWorkspace />
    </QueryClientProvider>,
  );
}

describe("WarehouseTransferWorkspace", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.sessionStorage.removeItem(
      "warehouse-transfer:tenant-1:pending-create",
    );
    vi.mocked(getWarehouseTransfers).mockResolvedValue({
      data: [],
      pagination: { total: 0, skip: 0, take: 20, pages: 0 },
    });
    vi.mocked(getAllInventoryItems).mockResolvedValue([]);
    const { getWarehouses } =
      await import("@/features/erp/warehouses/api/queries");
    vi.mocked(getWarehouses).mockResolvedValue([]);
  });

  it("opens and closes the create form from the transfer list", async () => {
    renderWorkspace();

    await screen.findByText("No warehouse transfers");
    expect(screen.getByText("Warehouse transfer workspace")).toBeTruthy();
    expect(screen.getByText("Transfer catalog")).toBeTruthy();
    expect(screen.getByLabelText("Search transfers")).toBeTruthy();
    expect(screen.getByLabelText("Transfer status")).toBeTruthy();
    expect(screen.getByLabelText("Transfer rows per page")).toBeTruthy();
    expect(screen.getByText("0 transfers")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New transfer" }));

    expect(await screen.findByLabelText("Source warehouse")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Close form" })
        .getAttribute("aria-expanded"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Close form" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Source warehouse")).toBeNull(),
    );
  });

  it("shows transfer routes and quantities in mobile cards", async () => {
    vi.mocked(getWarehouseTransfers).mockResolvedValue({
      data: [
        {
          id: "transfer-1",
          tenantId: "tenant-1",
          sourceWarehouseId: "warehouse-1",
          destinationWarehouseId: "warehouse-2",
          status: "PENDING",
          note: "Restock",
          createdAt: "2026-11-24T10:00:00.000Z",
          shippedAt: null,
          receivedAt: null,
          SourceWarehouse: {
            id: "warehouse-1",
            name: "Central",
            code: "WH-001",
            outletId: null,
          },
          DestinationWarehouse: {
            id: "warehouse-2",
            name: "North",
            code: "WH-002",
            outletId: null,
          },
          Items: [
            {
              id: "transfer-item-1",
              inventoryItemId: "item-1",
              quantity: 4,
              receivedQuantity: 0,
              InventoryItem: {
                id: "item-1",
                name: "Coffee beans",
                code: "COFFEE",
                unit: "kg",
              },
            },
          ],
        },
      ],
      pagination: { total: 1, skip: 0, take: 20, pages: 1 },
    });

    renderWorkspace();

    expect(await screen.findByText("Requested / received: 4 / 0")).toBeTruthy();
    expect(
      screen.getByText("Requested / received: 4 / 0").closest("section")
        ?.className,
    ).toContain("md:hidden");
    expect(
      screen
        .getAllByRole("link", { name: "Details" })
        .every(
          (link) =>
            link.getAttribute("href") === "/app/inventory/transfers/transfer-1",
        ),
    ).toBe(true);
  });
});
