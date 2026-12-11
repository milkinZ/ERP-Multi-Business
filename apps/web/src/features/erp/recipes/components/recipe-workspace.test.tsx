import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAllInventoryItems } from "@/features/erp/inventory/api/queries";
import { getRecipes } from "@/features/erp/recipes/api/queries";
import { RecipeWorkspace } from "./recipe-workspace";

const { getProductsMock } = vi.hoisted(() => ({ getProductsMock: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("socket.io-client", () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: [
          "recipe.read",
          "recipe.create",
          "recipe.update",
          "product.read",
          "inventory.read",
        ],
      },
    }),
}));

vi.mock("@/features/erp/products/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/products/api/queries")
    >();
  return { ...actual, getProducts: getProductsMock };
});

vi.mock("@/features/erp/inventory/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/inventory/api/queries")
    >();
  return { ...actual, getAllInventoryItems: vi.fn() };
});

vi.mock("@/features/erp/recipes/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/recipes/api/queries")>();
  return { ...actual, getRecipes: vi.fn() };
});

describe("RecipeWorkspace mobile catalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProductsMock.mockResolvedValue([
      {
        id: "product-1",
        name: "Flat white",
        price: 250,
        stockMode: "UNTRACKED",
      },
    ]);
    vi.mocked(getAllInventoryItems).mockResolvedValue([
      {
        id: "ingredient-1",
        code: "MILK",
        name: "Milk",
        type: "INGREDIENT",
        isActive: true,
        tenantId: "tenant-1",
        createdAt: "2026-03-10T09:00:00.000Z",
      },
    ]);
    vi.mocked(getRecipes).mockResolvedValue({
      data: [
        {
          id: "recipe-1",
          tenantId: "tenant-1",
          productId: "product-1",
          createdAt: "2026-03-10T09:00:00.000Z",
          updatedAt: "2026-03-10T09:00:00.000Z",
          revision: 1,
          publicationStatus: "PUBLISHED",
          isActive: true,
          archivedAt: null,
          Product: {
            id: "product-1",
            name: "Flat white",
            sku: "FW-1",
            isActive: true,
          },
          _count: { RecipeItem: 2 },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });

  it("shows recipe details and actions in mobile cards", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RecipeWorkspace />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("2 ingredients")).toBeTruthy();
    expect(screen.getByText("SKU: FW-1")).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: "Edit" })
        .every(
          (link) => link.getAttribute("href") === "/app/recipes/product-1/edit",
        ),
    ).toBe(true);
    expect(
      screen
        .getByText("2 ingredients")
        .closest("section")
        ?.className.includes("md:hidden"),
    ).toBe(true);
  });
});
