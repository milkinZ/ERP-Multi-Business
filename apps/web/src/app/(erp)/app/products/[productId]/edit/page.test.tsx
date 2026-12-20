import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getProduct } from "@/features/erp/products/api/queries";
import EditProductPage from "./page";

const { routerBack } = vi.hoisted(() => ({ routerBack: vi.fn() }));

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ productId: "product-1" }),
  useRouter: () => ({ back: routerBack, push: vi.fn() }),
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
    await importOriginal<typeof import("@/features/erp/products/api/queries")>();
  return { ...actual, getProduct: vi.fn() };
});

describe("Edit product page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getProduct).mockResolvedValue({
      id: "product-1",
      name: "Flat white",
      description: "Espresso with milk",
      sku: "FW-1",
      price: 250,
      stockMode: "UNTRACKED",
      kitchenCategory: "coffee",
      kitchenPrepTimeMinutes: 5,
    });
  });

  it("loads the selected product into a dedicated edit page", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <EditProductPage />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "Edit Flat white" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("Name")).toHaveProperty(
      "value",
      "Flat white",
    );
    expect(screen.getByLabelText(/SKU/)).toHaveProperty("value", "FW-1");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(routerBack).toHaveBeenCalledOnce();
  });
});
