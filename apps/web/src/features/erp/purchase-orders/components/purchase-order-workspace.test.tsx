import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelPurchaseOrder,
  getPurchaseOrders,
  updatePurchaseOrderStatus,
  type PurchaseOrder,
} from "@/features/erp/purchase-orders/api/queries";
import { PurchaseOrderWorkspace } from "./purchase-order-workspace";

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
        permissions: [
          "purchase_order.read",
          "purchase_order.create",
          "purchase_order.update",
          "purchase_order.approve",
          "purchase_order.receive",
          "supplier.read",
          "warehouse.read",
          "inventory.read",
        ],
      },
    }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/features/erp/inventory/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/inventory/api/queries")
    >();
  return { ...actual, getAllInventoryItems: vi.fn() };
});

vi.mock("@/features/erp/suppliers/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/suppliers/api/queries")
    >();
  return { ...actual, getSuppliers: vi.fn() };
});

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return { ...actual, getWarehouses: vi.fn() };
});

vi.mock("@/features/erp/purchase-orders/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/purchase-orders/api/queries")
    >();
  return {
    ...actual,
    cancelPurchaseOrder: vi.fn(),
    getPurchaseOrders: vi.fn(),
    updatePurchaseOrderStatus: vi.fn(),
  };
});

const orders: PurchaseOrder[] = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "RECEIVED",
  "REJECTED",
  "CANCELLED",
  "COMPLETED",
].map((status) => ({
  id: `po-${status.toLowerCase()}`,
  poNumber: `PO-${status}`,
  status: status as PurchaseOrder["status"],
  supplierId: "supplier-1",
  tenantId: "tenant-1",
  warehouseId: "warehouse-1",
  expectedDeliveryDate: null,
  totalAmount: 100,
  currencyCode: "USD",
  notes: null,
  receivedAt: null,
  completedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  PurchaseOrderItem: [],
}));

function getOrder(status: PurchaseOrder["status"]) {
  const order = orders.find((candidate) => candidate.status === status);
  if (!order) throw new Error(`Missing test Purchase Order for ${status}`);
  return order;
}

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PurchaseOrderWorkspace />
    </QueryClientProvider>,
  );
}

describe("PurchaseOrderWorkspace lifecycle actions", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const [
      { getAllInventoryItems },
      { getSuppliers },
      { getWarehouses },
    ] = await Promise.all([
      import("@/features/erp/inventory/api/queries"),
      import("@/features/erp/suppliers/api/queries"),
      import("@/features/erp/warehouses/api/queries"),
    ]);

    vi.mocked(getAllInventoryItems).mockResolvedValue([]);
    vi.mocked(getSuppliers).mockResolvedValue([]);
    vi.mocked(getWarehouses).mockResolvedValue([]);
    vi.mocked(getPurchaseOrders).mockResolvedValue({
      data: orders,
      pagination: { total: orders.length, skip: 0, take: 20, pages: 1 },
    });
    vi.mocked(updatePurchaseOrderStatus).mockResolvedValue(getOrder("PENDING"));
    vi.mocked(cancelPurchaseOrder).mockResolvedValue(getOrder("DRAFT"));
  });

  it("clears active filters when no Purchase Orders match", async () => {
    vi.mocked(getPurchaseOrders).mockResolvedValue({
      data: [],
      pagination: { total: 0, skip: 0, take: 20, pages: 0 },
    });
    renderWorkspace();

    await screen.findByText("No Purchase Orders yet");
    fireEvent.change(screen.getByLabelText("Search Purchase Orders"), {
      target: { value: "missing" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await screen.findByText("No Purchase Orders match these filters");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(screen.getByLabelText("Search Purchase Orders")).toHaveValue("");
    expect(await screen.findByText("No Purchase Orders yet")).toBeTruthy();
  });

  it("shows lifecycle actions supported by each Purchase Order status", async () => {
    renderWorkspace();

    const draftRow = await screen.findByRole("row", { name: /PO-DRAFT/ });
    const mobileCard = screen
      .getAllByRole("link", { name: "PO-DRAFT" })
      .find((link) => link.closest("article"))
      ?.closest("section");
    expect(mobileCard?.className).toContain("md:hidden");
    expect(screen.getByRole("table").closest(".hidden")).not.toBeNull();
    expect(within(draftRow).getByRole("button", { name: "Submit" })).toBeTruthy();
    expect(within(draftRow).getByRole("button", { name: "Cancel" })).toBeTruthy();

    const pendingRow = screen.getByRole("row", { name: /PO-PENDING/ });
    expect(within(pendingRow).getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(within(pendingRow).getByRole("button", { name: "Reject" })).toBeTruthy();
    expect(within(pendingRow).getByRole("button", { name: "Cancel" })).toBeTruthy();

    const approvedRow = screen.getByRole("row", { name: /PO-APPROVED/ });
    expect(
      within(approvedRow).getByRole("button", { name: "Receive" }),
    ).toBeTruthy();
    expect(within(approvedRow).getByRole("button", { name: "Cancel" })).toBeTruthy();

    const receivedRow = screen.getByRole("row", { name: /PO-RECEIVED/ });
    expect(within(receivedRow).getByRole("button", { name: "Complete" })).toBeTruthy();
    expect(within(receivedRow).queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("submits status changes and confirms Purchase Order cancellation", async () => {
    renderWorkspace();

    const pendingRow = await screen.findByRole("row", { name: /PO-PENDING/ });
    fireEvent.click(within(pendingRow).getByRole("button", { name: "Approve" }));
    await waitFor(() =>
      expect(updatePurchaseOrderStatus).toHaveBeenCalledWith(
        "test-token",
        "po-pending",
        "APPROVED",
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "PO-PENDING moved to APPROVED.",
    );

    const draftRow = screen.getByRole("row", { name: /PO-DRAFT/ });
    fireEvent.click(within(draftRow).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(cancelPurchaseOrder).toHaveBeenCalledWith(
        "test-token",
        "po-draft",
      ),
    );
    expect(window.confirm).toHaveBeenCalledWith(
      "Cancel Purchase Order PO-DRAFT?",
    );
  });
});
