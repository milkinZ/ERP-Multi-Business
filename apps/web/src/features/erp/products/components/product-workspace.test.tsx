import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteProduct,
  getProductStockConfiguration,
  getProducts,
} from "@/features/erp/products/api/queries";
import { ProductWorkspace } from "./product-workspace";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({
    locale: "en",
    t: (text: string) => text,
  }),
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
        permissions: [
          "product.read",
          "product.create",
          "product.update",
          "product.delete",
        ],
      },
    }),
}));

vi.mock("@/features/erp/products/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/erp/products/api/queries")
    >();
  return {
    ...actual,
    deleteProduct: vi.fn(),
    getProductStockConfiguration: vi.fn(),
    getProducts: vi.fn(),
  };
});

const product = {
  id: "product-1",
  name: "Flat white",
  description: "Espresso with milk",
  sku: "FW-1",
  price: 250,
  stockMode: "UNTRACKED" as const,
  isActive: true,
};

const productsResponse = {
  data: [product],
  pagination: { page: 1, limit: 20, total: 21, totalPages: 2 },
};

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProductWorkspace />
    </QueryClientProvider>,
  );
}

describe("ProductWorkspace catalog controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/app/products");
    vi.mocked(getProductStockConfiguration).mockResolvedValue({
      businessType: "CAFE",
      defaultStockMode: "RECIPE",
    });
    vi.mocked(getProducts).mockResolvedValue(productsResponse);
    vi.mocked(deleteProduct).mockResolvedValue({
      id: product.id,
      isActive: false,
    });
  });

  it("renders navigation links without nesting them in buttons", async () => {
    renderWorkspace();

    await screen.findAllByText("Flat white");

    expect(
      screen.getAllByRole("link").every((link) => !link.closest("button")),
    ).toBe(true);
  });

  it("searches by the applied search term and requests the next page", async () => {
    renderWorkspace();

    await screen.findAllByText("Flat white");
    expect(
      screen.getByText(
        "Search and manage the products available to this tenant.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("SKU: FW-1").closest("section")?.className,
    ).toContain("md:hidden");
    expect(
      screen.getByText("Price: 250").closest("article")?.className,
    ).toContain("rounded-2xl");
    expect(
      screen
        .getAllByRole("link", { name: "Edit" })
        .some(
          (link) =>
            link.getAttribute("href") === "/app/products/product-1/edit",
        ),
    ).toBe(true);
    expect(getProducts).toHaveBeenCalledWith("test-token", {
      page: 1,
      limit: 10,
      search: "",
      status: "ALL",
    });

    fireEvent.change(screen.getByLabelText("Search products"), {
      target: { value: "  milk  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(getProducts).toHaveBeenCalledWith("test-token", {
        page: 1,
        limit: 10,
        search: "milk",
        status: "ALL",
      }),
    );

    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(getProducts).toHaveBeenCalledWith("test-token", {
        page: 2,
        limit: 10,
        search: "milk",
        status: "ALL",
      }),
    );
    expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
    expect(new URLSearchParams(window.location.search).get("search")).toBe(
      "milk",
    );

    window.history.replaceState(null, "", "/app/products?page=1&search=beans");
    window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() =>
      expect(getProducts).toHaveBeenCalledWith("test-token", {
        page: 1,
        limit: 10,
        search: "beans",
        status: "ALL",
      }),
    );
    expect(screen.getByLabelText("Search products")).toHaveValue("beans");
  });

  it("restores catalog filters from the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/app/products?page=2&limit=50&status=INACTIVE&search=mocha",
    );
    renderWorkspace();

    await waitFor(() =>
      expect(getProducts).toHaveBeenCalledWith("test-token", {
        page: 2,
        limit: 50,
        search: "mocha",
        status: "INACTIVE",
      }),
    );
    await screen.findAllByText("Flat white");
    expect(screen.getByLabelText("Search products")).toHaveValue("mocha");
    expect(
      screen.getByRole("combobox", { name: "Product status" }),
    ).toHaveTextContent("Archived");
    expect(
      screen.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveTextContent("50");
  });

  it("requires confirmation and deactivates a product", async () => {
    renderWorkspace();

    await screen.findAllByText("Flat white");
    const deleteButton = screen
      .getAllByRole("button", { name: "Delete" })
      .at(0);
    if (!deleteButton) throw new Error("Delete button is missing");
    fireEvent.click(deleteButton);

    const confirmButton = screen
      .getAllByRole("button", { name: "Confirm" })
      .at(0);
    if (!confirmButton) throw new Error("Confirmation button is missing");
    fireEvent.click(confirmButton);

    await waitFor(() =>
      expect(deleteProduct).toHaveBeenCalledWith("test-token", product.id),
    );
    expect(
      await screen.findByText(
        "Product deactivated; its history and inventory are retained.",
      ),
    ).toBeTruthy();
  });
});
