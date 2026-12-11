import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAllOutlets } from "@/features/erp/outlets/api/queries";
import { getWarehouses } from "@/features/erp/warehouses/api/queries";
import { WarehouseWorkspace } from "./warehouse-workspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: ["warehouse.read", "warehouse.update", "outlet.read"],
      },
    }),
}));

vi.mock("@/features/erp/warehouses/components/warehouse-form", () => ({
  WarehouseForm: () => null,
}));

vi.mock("@/features/erp/warehouses/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/warehouses/api/queries")
    >();
  return {
    ...actual,
    getWarehouses: vi.fn(),
  };
});

vi.mock("@/features/erp/outlets/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/outlets/api/queries")>();
  return {
    ...actual,
    getAllOutlets: vi.fn(),
  };
});

describe("WarehouseWorkspace outlet column", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getWarehouses).mockResolvedValue([
      {
        id: "warehouse-1",
        tenantId: "tenant-1",
        name: "Main warehouse",
        code: "WH-001",
        outletId: "outlet-1",
        isActive: true,
        createdAt: "2026-03-10T09:00:00.000Z",
      },
    ]);
    vi.mocked(getAllOutlets).mockResolvedValue([
      {
        id: "outlet-1",
        tenantId: "tenant-1",
        name: "Central outlet",
        createdAt: "2026-03-10T09:00:00.000Z",
        updatedAt: "2026-03-10T09:00:00.000Z",
        isActive: true,
      },
    ]);
  });

  it("shows the outlet name as a link to its detail page", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <WarehouseWorkspace />
      </QueryClientProvider>,
    );

    const outletLink = await screen.findByRole("link", {
      name: "Central outlet",
    });
    expect(outletLink.getAttribute("href")).toBe("/app/outlets/outlet-1");
    expect(outletLink.className).toContain("cursor-pointer");
    expect(
      screen
        .getAllByRole("link", { name: "Edit" })
        .every(
          (link) =>
            link.getAttribute("href") === "/app/warehouses/warehouse-1/edit",
        ),
    ).toBe(true);
    expect(getAllOutlets).toHaveBeenCalledWith("test-token", {
      status: "ALL",
    });
  });
});
