import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getKitchenStations } from "@/features/erp/kitchen/api/queries";
import { getOutlets } from "@/features/erp/outlets/api/queries";
import {
  createProduct,
  updateProduct,
} from "@/features/erp/products/api/queries";
import { ProductForm } from "./product-form";

const { authSession } = vi.hoisted(() => ({
  authSession: {
    scope: "tenant",
    userId: "user-1",
    tenantId: "tenant-1",
    outletId: "outlet-1" as string | null,
    permissions: ["kitchen.read"] as string[],
  },
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: authSession,
    }),
}));

vi.mock("@/features/erp/kitchen/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/kitchen/api/queries")>();
  return { ...actual, getKitchenStations: vi.fn() };
});

vi.mock("@/features/erp/outlets/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/outlets/api/queries")>();
  return { ...actual, getOutlets: vi.fn() };
});

vi.mock("@/features/erp/products/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/products/api/queries")
    >();
  return {
    ...actual,
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
  };
});

function renderProductForm() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProductForm
        onCreated={vi.fn()}
        defaultStockMode="UNTRACKED"
        businessType="CAFE"
      />
    </QueryClientProvider>,
  );
}

describe("ProductForm Kitchen category", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authSession.outletId = "outlet-1";
    authSession.permissions = ["kitchen.read"];
  });

  it("offers unique categories from active stations in the current outlet", async () => {
    vi.mocked(getKitchenStations).mockResolvedValue([
      {
        id: "station-1",
        tenantId: "tenant-1",
        outletId: "outlet-1",
        name: "Grill",
        displayOrder: 0,
        isActive: true,
        Categories: [
          { id: "category-1", category: "Hot Food" },
          { id: "category-2", category: "hot food" },
        ],
      },
      {
        id: "station-2",
        tenantId: "tenant-1",
        outletId: "outlet-1",
        name: "Archived station",
        displayOrder: 1,
        isActive: false,
        Categories: [{ id: "category-3", category: "Archived" }],
      },
    ]);

    renderProductForm();

    const categorySelect = screen.getByLabelText(/Kitchen category/);
    await waitFor(() =>
      expect(
        within(categorySelect).getByRole("option", { name: "Hot Food" }),
      ).toBeTruthy(),
    );

    expect(
      within(categorySelect).queryByRole("option", { name: "hot food" }),
    ).toBeNull();
    expect(
      within(categorySelect).queryByRole("option", { name: "Archived" }),
    ).toBeNull();
    expect(getKitchenStations).toHaveBeenCalledWith("test-token", "outlet-1");
  });

  it("submits edited product values through the update endpoint", async () => {
    vi.mocked(getKitchenStations).mockResolvedValue([
      {
        id: "station-1",
        tenantId: "tenant-1",
        outletId: "outlet-1",
        name: "Grill",
        displayOrder: 0,
        isActive: true,
        Categories: [{ id: "category-1", category: "Hot Food" }],
      },
    ]);
    vi.mocked(updateProduct).mockResolvedValue({
      id: "product-1",
      name: "Updated dish",
      price: 600,
      stockMode: "UNTRACKED",
    });

    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false } },
          })
        }
      >
        <ProductForm
          onCreated={vi.fn()}
          defaultStockMode="UNTRACKED"
          businessType="CAFE"
          product={{
            id: "product-1",
            name: "Old dish",
            description: "Old description",
            sku: "OLD-1",
            kitchenCategory: "hot food",
            kitchenPrepTimeMinutes: 5,
            price: 500,
            stockMode: "UNTRACKED",
          }}
        />
      </QueryClientProvider>,
    );

    await screen.findByRole("option", { name: "Hot Food" });
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Updated dish" },
    });
    fireEvent.change(screen.getByLabelText(/Price/), {
      target: { value: "600" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updateProduct).toHaveBeenCalledWith("test-token", "product-1", {
        name: "Updated dish",
        description: "Old description",
        sku: "OLD-1",
        kitchenCategory: "hot food",
        kitchenPrepTimeMinutes: 5,
        price: 600,
      }),
    );
  });

  it("creates a product with the selected outlet scope", async () => {
    authSession.outletId = null;
    authSession.permissions = ["kitchen.read", "outlet.read"];
    vi.mocked(getKitchenStations).mockResolvedValue([]);
    vi.mocked(getOutlets).mockResolvedValue({
      data: [
        {
          id: "outlet-2",
          tenantId: "tenant-1",
          name: "Downtown",
          createdAt: "",
          updatedAt: "",
          isActive: true,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    vi.mocked(createProduct).mockResolvedValue({
      id: "product-2",
      name: "Coffee",
      price: 250,
      stockMode: "UNTRACKED",
      outletId: "outlet-2",
    });

    renderProductForm();

    await screen.findByRole("option", { name: "Downtown" });
    fireEvent.change(await screen.findByLabelText(/Outlet scope/), {
      target: { value: "outlet-2" },
    });
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Coffee" },
    });
    fireEvent.change(screen.getByLabelText(/Price/), {
      target: { value: "250" },
    });
    expect(screen.getByLabelText("Name")).toHaveProperty("value", "Coffee");
    expect(screen.getByLabelText(/Price/)).toHaveProperty("value", "250");
    expect(screen.getByLabelText(/Outlet scope/)).toHaveProperty(
      "value",
      "outlet-2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Create product" }));

    await waitFor(() =>
      expect(createProduct).toHaveBeenCalledWith(
        "test-token",
        expect.objectContaining({ name: "Coffee", outletId: "outlet-2" }),
      ),
    );
  });

  it("updates an existing product to tenant-wide scope", async () => {
    authSession.outletId = null;
    authSession.permissions = ["kitchen.read", "outlet.read"];
    vi.mocked(getKitchenStations).mockResolvedValue([]);
    vi.mocked(getOutlets).mockResolvedValue({
      data: [
        {
          id: "outlet-1",
          tenantId: "tenant-1",
          name: "Downtown",
          createdAt: "",
          updatedAt: "",
          isActive: true,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    vi.mocked(updateProduct).mockResolvedValue({
      id: "product-1",
      name: "Coffee",
      price: 250,
      stockMode: "UNTRACKED",
      outletId: null,
    });

    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false } },
          })
        }
      >
        <ProductForm
          onCreated={vi.fn()}
          defaultStockMode="UNTRACKED"
          businessType="CAFE"
          product={{
            id: "product-1",
            name: "Coffee",
            price: 250,
            stockMode: "UNTRACKED",
            outletId: "outlet-1",
          }}
        />
      </QueryClientProvider>,
    );

    await screen.findByRole("option", { name: "Downtown" });
    fireEvent.change(await screen.findByLabelText(/Outlet scope/), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updateProduct).toHaveBeenCalledWith(
        "test-token",
        "product-1",
        expect.objectContaining({ outletId: null }),
      ),
    );
  });
});
