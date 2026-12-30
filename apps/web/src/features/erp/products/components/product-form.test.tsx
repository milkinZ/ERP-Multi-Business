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
    vi.mocked(getKitchenStations).mockResolvedValue([]);
  });

  it("focuses a linked validation summary and its invalid field", async () => {
    renderProductForm();

    fireEvent.click(screen.getByRole("button", { name: "Create product" }));

    const summary = await screen.findByRole("alert", {
      name: "Review the product details",
    });
    expect(document.activeElement).toBe(summary);
    expect(summary).toHaveTextContent("Review the product details");
    const nameErrorLink = screen.getByRole("link", {
      name: "Name: Product name is required",
    });
    fireEvent.click(nameErrorLink);
    const nameInput = document.getElementById("product-name");
    expect(document.activeElement).toBe(nameInput);
    expect(nameInput).toHaveAttribute("aria-describedby", "product-name-error");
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

    const categorySelect = screen.getByRole("combobox", {
      name: "Kitchen category",
    });
    await waitFor(() => expect(categorySelect).not.toBeDisabled());
    fireEvent.click(categorySelect);
    const categoryOptions = within(
      screen.getByRole("listbox", {
        name: "Kitchen category options",
      }),
    );
    await waitFor(() =>
      expect(
        categoryOptions.getByRole("option", { name: "Hot Food" }),
      ).toBeTruthy(),
    );

    expect(
      categoryOptions.queryByRole("option", { name: "hot food" }),
    ).toBeNull();
    expect(
      categoryOptions.queryByRole("option", { name: "Archived" }),
    ).toBeNull();
    fireEvent.click(categoryOptions.getByRole("option", { name: "Hot Food" }));
    expect(categorySelect).toHaveTextContent("Hot Food");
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

    const categorySelect = screen.getByRole("combobox", {
      name: "Kitchen category",
    });
    await waitFor(() => expect(categorySelect).not.toBeDisabled());
    fireEvent.click(categorySelect);
    fireEvent.click(await screen.findByRole("option", { name: "Hot Food" }));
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

    const outletSelect = screen.getByRole("combobox", { name: "Outlet scope" });
    await waitFor(() => expect(outletSelect).not.toBeDisabled());
    fireEvent.click(outletSelect);
    fireEvent.click(await screen.findByRole("option", { name: "Downtown" }));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Coffee" },
    });
    fireEvent.change(screen.getByLabelText(/Price/), {
      target: { value: "250" },
    });
    expect(screen.getByLabelText("Name")).toHaveProperty("value", "Coffee");
    expect(screen.getByLabelText(/Price/)).toHaveProperty("value", "250");
    expect(outletSelect).toHaveTextContent("Downtown");
    expect(
      document.querySelector<HTMLSelectElement>('select[name="outletId"]'),
    ).toHaveValue("outlet-2");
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

    const outletSelect = screen.getByRole("combobox", { name: "Outlet scope" });
    await waitFor(() => expect(outletSelect).not.toBeDisabled());
    fireEvent.click(outletSelect);
    fireEvent.click(
      await screen.findByRole("option", { name: "All outlets (tenant-wide)" }),
    );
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
