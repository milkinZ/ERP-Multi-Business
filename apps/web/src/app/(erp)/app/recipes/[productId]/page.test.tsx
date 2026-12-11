import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getRecipeByProduct,
  getRecipeCost,
} from "@/features/erp/recipes/api/queries";
import RecipeDetailPage from "./page";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ productId: "product-1" }),
  useRouter: () => ({ push: routerPush }),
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
          "recipe.update",
          "recipe.create",
          "product.read",
        ],
      },
    }),
}));

vi.mock("@/features/erp/recipes/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/recipes/api/queries")
    >();
  return {
    ...actual,
    getRecipeByProduct: vi.fn(),
    getRecipeCost: vi.fn(),
  };
});

describe("Recipe detail page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRecipeByProduct).mockResolvedValue({
      id: "recipe-1",
      tenantId: "tenant-1",
      productId: "product-1",
      revision: 3,
      publicationStatus: "PUBLISHED",
      isActive: true,
      archivedAt: null,
      createdAt: "2025-01-01T10:00:00.000Z",
      updatedAt: "2025-01-02T10:00:00.000Z",
      Product: {
        id: "product-1",
        name: "Mocha",
        sku: "MOCHA-1",
        price: 42000,
        tenantId: "tenant-1",
      },
      RecipeItem: [
        {
          id: "recipe-item-1",
          recipeId: "recipe-1",
          inventoryItemId: "ingredient-1",
          quantity: 0.02,
          unit: "kg",
          InventoryItem: {
            id: "ingredient-1",
            code: "COCOA",
            name: "Cocoa powder",
            unit: "kg",
            type: "INGREDIENT",
            isActive: true,
            tenantId: "tenant-1",
            createdAt: "2025-01-01T10:00:00.000Z",
          },
        },
      ],
    });
    vi.mocked(getRecipeCost).mockResolvedValue({
      productId: "product-1",
      recipeId: "recipe-1",
      revision: 3,
      basis: "INVENTORY_VALUATION",
      currencyCode: "IDR",
      isEstimate: true,
      totalCost: 1250,
      status: "COMPLETE",
      lines: [],
    });
  });

  it("shows recipe metadata and composition on its own detail page", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RecipeDetailPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Mocha" })).toBeTruthy();
    expect(screen.getByText("Cocoa powder")).toBeTruthy();
    expect(screen.getByText("INGREDIENT")).toBeTruthy();
    expect(screen.getByText("Published")).toBeTruthy();
    expect((await screen.findAllByText(/1\.250/)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Duplicate" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Archive" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit recipe" }).getAttribute("href"),
    ).toBe("/app/recipes/product-1/edit");
    expect(getRecipeByProduct).toHaveBeenCalledWith(
      "test-token",
      "product-1",
    );
    expect(getRecipeCost).toHaveBeenCalledWith("test-token", "product-1");
  });
});
