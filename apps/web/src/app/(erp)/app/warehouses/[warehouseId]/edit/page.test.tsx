import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getWarehouse } from "@/features/erp/warehouses/api/queries";
import EditWarehousePage from "./page";

const { routerBack } = vi.hoisted(() => ({ routerBack: vi.fn() }));

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ warehouseId: "warehouse-1" }),
  useRouter: () => ({ back: routerBack }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: ["warehouse.read", "warehouse.update"],
      },
    }),
}));

vi.mock("@/features/erp/warehouses/components/warehouse-form", () => ({
  WarehouseForm: ({ warehouse }: { warehouse: { name: string } }) => (
    <div>Editing {warehouse.name}</div>
  ),
}));

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return { ...actual, getWarehouse: vi.fn() };
});

describe("Edit warehouse page", () => {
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
  });

  it("loads the selected warehouse and returns with Cancel", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <EditWarehousePage />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "Edit Main warehouse" }),
    ).toBeTruthy();
    expect(screen.getByText("Editing Main warehouse")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(routerBack).toHaveBeenCalledOnce();
    expect(getWarehouse).toHaveBeenCalledWith("test-token", "warehouse-1");
  });
});
