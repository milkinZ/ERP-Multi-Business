import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelWarehouseTransfer,
  getInventoryItems,
  getWarehouseTransfers,
  shipWarehouseTransfer,
} from "@/features/erp/inventory/api/queries";
import { WarehouseTransferWorkspace } from "./warehouse-transfer-workspace";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({
    t: (
      text: string,
      values?: Record<string, string | number>,
    ) =>
      values
        ? text.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
            Object.hasOwn(values, key) ? String(values[key]) : placeholder,
          )
        : text,
  }),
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
    cancelWarehouseTransfer: vi.fn(),
    getInventoryItems: vi.fn(),
    getWarehouseTransfers: vi.fn(),
    shipWarehouseTransfer: vi.fn(),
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
    vi.mocked(cancelWarehouseTransfer).mockResolvedValue({} as never);
    vi.mocked(getInventoryItems).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    vi.mocked(shipWarehouseTransfer).mockResolvedValue({} as never);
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

  it("searches transfer items through the paginated inventory API", async () => {
    renderWorkspace();

    fireEvent.click(await screen.findByRole("button", { name: "New transfer" }));
    const itemPicker = await screen.findByRole("combobox", {
      name: "Inventory item",
    });
    await waitFor(() =>
      expect(getInventoryItems).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({ page: 1, limit: 100 }),
      ),
    );

    fireEvent.change(itemPicker, { target: { value: "flour" } });
    await waitFor(
      () =>
        expect(getInventoryItems).toHaveBeenCalledWith(
          "test-token",
          expect.objectContaining({
            page: 1,
            limit: 100,
            search: "flour",
          }),
        ),
      { timeout: 1500 },
    );
  });

  it("rejects search text until an inventory item is selected", async () => {
    renderWorkspace();

    fireEvent.click(await screen.findByRole("button", { name: "New transfer" }));
    const itemPicker = await screen.findByRole("combobox", {
      name: "Inventory item",
    });
    expect(itemPicker.getAttribute("aria-required")).toBe("true");
    fireEvent.change(itemPicker, { target: { value: "flour" } });

    const form = itemPicker.closest("form");
    if (!form) throw new Error("Expected transfer creation form");
    fireEvent.submit(form);

    expect(
      await screen.findByText(
        "Select an inventory item and quantity for every transfer line.",
      ),
    ).toBeTruthy();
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
    expect(
      screen.getByText(
        "Search and status filters apply to this page only.",
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search transfers"), {
      target: { value: "not a matching transfer" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(
      await screen.findByText(
        "No transfers on this page match your search and status filters.",
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search transfers"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const shipButton = screen.getAllByRole("button", { name: "Ship" })[0];
    if (!shipButton) throw new Error("Expected transfer ship action");
    fireEvent.click(shipButton);
    expect(
      await screen.findByText(
        "Shipping deducts the requested quantities from the source warehouse and moves the transfer into transit.",
      ),
    ).toBeTruthy();
    expect(shipWarehouseTransfer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ship transfer" }));
    await waitFor(() =>
      expect(shipWarehouseTransfer).toHaveBeenCalledWith(
        "test-token",
        "transfer-1",
      ),
    );
  });
});
