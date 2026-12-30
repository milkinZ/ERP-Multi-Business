import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getWarehouses } from "@/features/erp/warehouses/api/queries";
import { InventoryMutationForm } from "./inventory-mutation-form";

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
        permissions: ["inventory.adjust"],
      },
    }),
}));

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return { ...actual, getWarehouses: vi.fn() };
});

describe("InventoryMutationForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getWarehouses).mockResolvedValue([
      {
        id: "warehouse-1",
        name: "Central",
        code: "WH-1",
        isActive: true,
      } as never,
    ]);
  });

  it("associates validation messages with invalid controls and focuses the first", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <InventoryMutationForm items={[]} onSaved={vi.fn()} />
      </QueryClientProvider>,
    );

    const submitButton = await screen.findByRole("button", {
      name: "Apply inventory operation",
    });
    await waitFor(() => expect(submitButton).not.toBeDisabled());
    fireEvent.click(submitButton);

    const itemField = screen.getByRole("combobox", {
      name: /Inventory item/,
    });
    await waitFor(() => {
      expect(itemField).toHaveAttribute("aria-invalid", "true");
      expect(itemField).toHaveFocus();
    });
    const errorId = itemField.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();
    expect(document.getElementById(errorId!)).toHaveTextContent(
      "Inventory item is required",
    );

    const warehouseField = screen.getByRole("combobox", { name: /Warehouse/ });
    expect(warehouseField).toHaveAttribute("aria-invalid", "true");
    expect(
      document.getElementById(
        warehouseField.getAttribute("aria-describedby")!,
      ),
    ).toHaveTextContent("Warehouse is required");
  });
});
