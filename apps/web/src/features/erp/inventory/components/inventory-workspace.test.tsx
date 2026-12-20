import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getAllInventoryItems,
  getInventoryHistory,
  getInventoryItems,
} from "@/features/erp/inventory/api/queries";
import { InventoryWorkspace } from "./inventory-workspace";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({
    t: (text: string, values?: Record<string, string | number>) =>
      Object.entries(values ?? {}).reduce(
        (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
        text,
      ),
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
        permissions: ["inventory.read", "inventory.adjust", "warehouse.read"],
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
    getInventoryHistory: vi.fn(),
    getInventoryItems: vi.fn(),
  };
});

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return { ...actual, getWarehouses: vi.fn() };
});

const inventoryItem = {
  id: "inventory-1",
  code: "MILK-1",
  name: "Whole milk",
  description: "Fresh whole milk",
  unit: "L",
  type: "INGREDIENT" as const,
  isActive: true,
  tenantId: "tenant-1",
  createdAt: "2026-11-24T00:00:00.000Z",
};

function renderWorkspace(view: "items" | "activity" = "items") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <InventoryWorkspace view={view} />
    </QueryClientProvider>,
  );
}

describe("InventoryWorkspace item list", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const { getWarehouses } =
      await import("@/features/erp/warehouses/api/queries");
    vi.mocked(getWarehouses).mockResolvedValue([]);
    vi.mocked(getInventoryItems).mockResolvedValue({
      data: [inventoryItem],
      pagination: { page: 1, limit: 20, total: 31, totalPages: 2 },
    });
    vi.mocked(getAllInventoryItems).mockResolvedValue([inventoryItem]);
    vi.mocked(getInventoryHistory).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("clears active filters from an empty result state", async () => {
    vi.mocked(getInventoryItems).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    renderWorkspace();

    await screen.findByText("Add an inventory item to start tracking stock and movements.");
    fireEvent.change(screen.getByLabelText("Search inventory"), {
      target: { value: "missing" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await screen.findByText("No inventory items match the selected filters.");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(screen.getByLabelText("Search inventory")).toHaveValue("");
    expect(screen.getByLabelText("Inventory item type")).toHaveValue("");
    expect(await screen.findByText("Add an inventory item to start tracking stock and movements.")).toBeTruthy();
  });

  it("searches, filters, changes page size, and paginates inventory records", async () => {
    renderWorkspace();

    await screen.findAllByText("Whole milk");
    expect(screen.getByText("Inventory workspace")).toBeTruthy();
    expect(screen.getByText("Inventory catalog")).toBeTruthy();
    expect(
      screen.getByText("Type: INGREDIENT").closest("section")?.className,
    ).toContain("md:hidden");
    expect(screen.queryByLabelText("Inventory history sort order")).toBeNull();
    expect(getInventoryItems).toHaveBeenCalledWith("test-token", {
      page: 1,
      limit: 20,
      status: "ALL",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    fireEvent.click(screen.getByRole("button", { name: "New inventory item" }));
    expect(await screen.findByLabelText("Item name")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close form" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Item name")).toBeNull(),
    );

    fireEvent.change(screen.getByLabelText("Search inventory"), {
      target: { value: " milk " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(getInventoryItems).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({ page: 1, search: "milk" }),
      ),
    );

    fireEvent.change(screen.getByLabelText("Inventory item type"), {
      target: { value: "INGREDIENT" },
    });
    fireEvent.change(screen.getByLabelText("Inventory rows per page"), {
      target: { value: "10" },
    });

    await waitFor(() =>
      expect(getInventoryItems).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({
          page: 1,
          limit: 10,
          search: "milk",
          type: "INGREDIENT",
        }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(getInventoryItems).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({
          page: 2,
          limit: 10,
          search: "milk",
          type: "INGREDIENT",
        }),
      ),
    );
  });

  it("combines stock operations with movement history and toggles the operation form", async () => {
    renderWorkspace("activity");

    await screen.findByText("Movement History");
    expect(screen.getByLabelText("Inventory history sort order")).toBeTruthy();
    expect(screen.getByLabelText("Search movement history")).toBeTruthy();
    expect(screen.getByLabelText("Movement type")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Movement type"), {
      target: { value: "WASTE" },
    });
    fireEvent.change(screen.getByLabelText("Sort movement history by"), {
      target: { value: "quantity" },
    });
    fireEvent.change(screen.getByLabelText("Inventory history sort order"), {
      target: { value: "asc" },
    });
    await waitFor(() =>
      expect(getInventoryHistory).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({
          page: 1,
          limit: 20,
          type: "WASTE",
          sortBy: "quantity",
          sortOrder: "asc",
        }),
      ),
    );
    expect(await screen.findByText("No movement history found")).toBeTruthy();
    expect(screen.getByText("Total inventory movements: 0")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "New stock operation" }),
    );
    expect(await screen.findByLabelText("Operation")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close form" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Operation")).toBeNull(),
    );
    expect(getInventoryHistory).toHaveBeenCalled();
    expect(getAllInventoryItems).toHaveBeenCalledWith("test-token");
  });

  it("shows movement details in mobile history cards", async () => {
    vi.mocked(getInventoryHistory).mockResolvedValue({
      data: [
        {
          id: "movement-1",
          tenantId: "tenant-1",
          type: "STOCK_IN",
          quantity: 5,
          unit: "L",
          createdAt: "2026-11-24T10:00:00.000Z",
          inventoryItemId: "inventory-1",
          InventoryItem: {
            id: "inventory-1",
            name: "Whole milk",
            code: "MILK-1",
            type: "INGREDIENT",
            unit: "L",
          },
          Warehouse: {
            id: "warehouse-1",
            name: "Main warehouse",
            code: "WH-001",
          },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderWorkspace("activity");

    expect(await screen.findByText("Quantity: 5 L")).toBeTruthy();
    expect(
      screen.getByText("Warehouse: Main warehouse").closest("section")
        ?.className,
    ).toContain("md:hidden");
    expect(
      screen
        .getByText("Warehouse: Main warehouse")
        .closest("article")
        ?.querySelector("a")
        ?.getAttribute("href"),
    ).toBe("/app/inventory/movements/movement-1");
  });
});
