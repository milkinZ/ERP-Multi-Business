import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createInventoryItem,
  updateInventoryItem,
  type InventoryItem,
} from "@/features/erp/inventory/api/queries";
import { InventoryItemForm } from "./inventory-item-form";

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: { tenantId: "tenant-1" },
    }),
}));

vi.mock("@/features/erp/inventory/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/inventory/api/queries")
    >();
  return {
    ...actual,
    createInventoryItem: vi.fn(),
    updateInventoryItem: vi.fn(),
  };
});

const productInventoryItem: InventoryItem = {
  id: "product-item-1",
  code: "PROD-1",
  name: "Coffee",
  description: "Retail coffee",
  unit: "each",
  type: "PRODUCT",
  isActive: true,
  tenantId: "tenant-1",
  createdAt: "2026-11-25T00:00:00.000Z",
};

function renderForm(item?: InventoryItem) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <InventoryItemForm item={item} />
    </QueryClientProvider>,
  );
}

describe("InventoryItemForm product type ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createInventoryItem).mockResolvedValue({
      ...productInventoryItem,
      type: "INGREDIENT",
    });
    vi.mocked(updateInventoryItem).mockResolvedValue(productInventoryItem);
  });

  it("does not offer PRODUCT when creating an inventory item", async () => {
    renderForm();

    expect(screen.queryByRole("option", { name: "PRODUCT" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Item name"), {
      target: { value: "Coffee beans" },
    });
    fireEvent.change(screen.getByLabelText("Unit"), {
      target: { value: "kg" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create item" }));

    await waitFor(() =>
      expect(createInventoryItem).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({
          name: "Coffee beans",
          type: "INGREDIENT",
          unit: "kg",
        }),
      ),
    );
  });

  it("preserves existing product inventory records without exposing type editing", async () => {
    renderForm(productInventoryItem);

    expect(screen.getByText("PRODUCT · Managed in Products")).toBeTruthy();
    expect(screen.queryByLabelText("Type")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updateInventoryItem).toHaveBeenCalledWith(
        "test-token",
        productInventoryItem.id,
        expect.not.objectContaining({ type: "PRODUCT" }),
      ),
    );
  });
});
