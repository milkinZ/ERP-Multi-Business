import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getProduct } from "@/features/erp/products/api/queries";
import ProductDetailPage from "./page";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({
    locale: "en",
    t: (text: string) => text,
  }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ productId: "product-1" }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: {
        scope: "tenant",
        userId: "user-1",
        tenantId: "tenant-1",
        permissions: ["product.read", "product.update"],
      },
    }),
}));

vi.mock("@/features/erp/products/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/products/api/queries")
    >();
  return { ...actual, getProduct: vi.fn() };
});

describe("Product detail page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProduct).mockResolvedValue({
      id: "product-1",
      name: "Mocha",
      description: "Espresso, chocolate, and steamed milk",
      sku: "MOCHA-1",
      price: 42000,
      isActive: true,
      stockMode: "RECIPE",
      kitchenCategory: "hot drinks",
      kitchenPrepTimeMinutes: 6,
      Tenant: { currencyCode: "IDR" },
      Recipe: {
        id: "recipe-1",
        isActive: true,
        publicationStatus: "PUBLISHED",
        revision: 3,
        _count: { RecipeItem: 1 },
        RecipeItem: [
          {
            id: "recipe-item-1",
            quantity: 0.02,
            unit: "kg",
            InventoryItem: {
              id: "ingredient-1",
              code: "COCOA",
              name: "Cocoa powder",
              unit: "kg",
              isActive: true,
            },
          },
        ],
      },
    });
  });

  it("renders product identity, recipe ingredients, and Kitchen settings", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ProductDetailPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Mocha" })).toBeTruthy();
    expect(screen.getByText("IDR 42,000")).toBeTruthy();
    expect(screen.getByText("MOCHA-1")).toBeTruthy();
    expect(
      screen.getByText("Espresso, chocolate, and steamed milk"),
    ).toBeTruthy();
    expect(screen.getByText("Cocoa powder")).toBeTruthy();
    expect(screen.getByText("hot drinks")).toBeTruthy();
    expect(screen.getByText("6 minutes")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Edit product" }).getAttribute("href"),
    ).toBe("/app/products/product-1/edit");
    expect(getProduct).toHaveBeenCalledWith("test-token", "product-1");
  });
});
