import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getOrders,
  type SalesOrder,
  type SalesOrderPage,
} from "@/features/erp/orders/api/queries";
import { getAllOutlets, type Outlet } from "@/features/erp/outlets/api/queries";
import { OrderWorkspace } from "./order-workspace";

const { mockAuth } = vi.hoisted(() => ({
  mockAuth: {
    session: null as null | {
      scope: string;
      userId: string;
      tenantId: string;
      outletId: string | null;
      permissions: string[];
    },
  },
}));

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({
    locale: "en",
    t: (text: string, values?: Record<string, string | number>) =>
      Object.entries(values ?? {}).reduce(
        (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
        text,
      ),
  }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      accessToken: "test-token",
      session: mockAuth.session,
    }),
}));

vi.mock("@/features/erp/orders/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/orders/api/queries")>();
  return { ...actual, getOrders: vi.fn() };
});

vi.mock("@/features/erp/outlets/api/queries", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/erp/outlets/api/queries")>();
  return { ...actual, getAllOutlets: vi.fn() };
});

const order: SalesOrder = {
  id: "order-1",
  orderNumber: "ORD-1",
  status: "PAID",
  orderMode: "REGULAR",
  paymentStatus: "PAID",
  paidAmount: 200,
  kitchenReleasedAt: null,
  totalAmount: 200,
  currencyCode: "USD",
  tenantId: "tenant-1",
  outletId: "outlet-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  SalesOrderItem: [
    {
      id: "item-1",
      productId: "product-1",
      quantity: 1,
      price: 200,
      subtotal: 200,
    },
  ],
};

const outlets: Outlet[] = [
  {
    id: "outlet-1",
    tenantId: "tenant-1",
    name: "Downtown",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    isActive: true,
  },
];

function page(skip = 0, total = 31): SalesOrderPage {
  return {
    data: [order],
    pagination: {
      total,
      skip,
      take: 20,
      pages: Math.ceil(total / 20),
    },
  };
}

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <OrderWorkspace />
    </QueryClientProvider>,
  );
}

describe("OrderWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.session = {
      scope: "tenant",
      userId: "user-1",
      tenantId: "tenant-1",
      outletId: null,
      permissions: ["outlet.read"],
    };
    vi.mocked(getOrders).mockResolvedValue(page());
    vi.mocked(getAllOutlets).mockResolvedValue(outlets);
  });

  it("sends selected search, status, payment, date, and outlet filters to the API", async () => {
    renderWorkspace();

    await screen.findAllByText("ORD-1");
    await screen.findByRole("option", { name: "Downtown" });

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "COMPLETED" },
    });
    fireEvent.change(screen.getByLabelText("Payment status"), {
      target: { value: "FAILED" },
    });
    fireEvent.change(screen.getByLabelText("Created from"), {
      target: { value: "2026-01-01" },
    });
    fireEvent.change(screen.getByLabelText("Created to"), {
      target: { value: "2026-01-31" },
    });
    fireEvent.change(screen.getByLabelText("Outlet"), {
      target: { value: "outlet-1" },
    });
    fireEvent.change(screen.getByLabelText("Search orders"), {
      target: { value: "ORD-100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() =>
      expect(getOrders).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({
          status: "COMPLETED",
          paymentStatus: "FAILED",
          fromDate: "2026-01-01",
          toDate: "2026-01-31",
          outletId: "outlet-1",
          search: "ORD-100",
          skip: 0,
          take: 20,
        }),
      ),
    );
  });

  it("paginates through the server response", async () => {
    vi.mocked(getOrders).mockImplementation(async (_token, filters) =>
      page(filters?.skip ?? 0),
    );
    renderWorkspace();

    await screen.findAllByText("ORD-1");
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() =>
      expect(getOrders).toHaveBeenLastCalledWith(
        "test-token",
        expect.objectContaining({ skip: 20, take: 20 }),
      ),
    );
  });

  it("does not offer outlet filters or send outlet selection for outlet-scoped users", async () => {
    mockAuth.session = {
      scope: "tenant",
      userId: "user-1",
      tenantId: "tenant-1",
      outletId: "outlet-1",
      permissions: ["outlet.read"],
    };
    renderWorkspace();

    await screen.findAllByText("ORD-1");

    expect(screen.queryByLabelText("Outlet")).toBeNull();
    expect(getAllOutlets).not.toHaveBeenCalled();
    expect(getOrders).toHaveBeenLastCalledWith(
      "test-token",
      expect.not.objectContaining({ outletId: expect.anything() }),
    );
  });
});
