import { apiRequest } from "@/lib/api/client";

export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "COMPLETED"
  | "CANCELLED"
  | "IN_PROGRESS"
  | "READY";
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";
export type OrderMode = "REGULAR" | "OPEN_BILL";
export type PaymentMethod = "CASH" | "QRIS" | "TRANSFER";
export type SalesOrderFilters = {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  outletId?: string;
  skip?: number;
  take?: number;
  search?: string;
  fromDate?: string;
  toDate?: string;
  sortBy?: "createdAt" | "orderNumber" | "totalAmount" | "status";
  sortOrder?: "asc" | "desc";
};

export type SalesOrderItem = {
  id: string;
  productId: string;
  quantity: number;
  price: number;
  subtotal: number;
  Product?: {
    id: string;
    name: string;
    sku?: string | null;
  };
};

export type SalesOrder = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  orderMode: OrderMode;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  kitchenReleasedAt: string | null;
  totalAmount: number;
  currencyCode: string | null;
  tenantId: string;
  outletId?: string | null;
  createdAt: string;
  SalesOrderItem: SalesOrderItem[];
};

export type SalesOrderPage = {
  data: SalesOrder[];
  pagination: { total: number; skip: number; take: number; pages: number };
};

export type CreateOrderInput = {
  orderMode: OrderMode;
  items: Array<{ productId: string; quantity: number }>;
};

export type PayOrderInput = {
  orderId: string;
  method: PaymentMethod;
  amount: number;
};

export const orderKeys = {
  all: (tenantId: string) => ["orders", tenantId] as const,
  list: (
    tenantId: string,
    sessionOutletId: string | null,
    filters: SalesOrderFilters,
  ) =>
    ["orders", tenantId, "list", sessionOutletId ?? "tenant", filters] as const,
  detail: (tenantId: string, orderId: string, sessionOutletId: string | null) =>
    [
      "orders",
      tenantId,
      "detail",
      sessionOutletId ?? "tenant",
      orderId,
    ] as const,
};

const authHeaders = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
});

export function getOrders(
  accessToken: string,
  filters: SalesOrderFilters = {},
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const query = params.toString();
  return apiRequest<SalesOrderPage>(`/salesOrders${query ? `?${query}` : ""}`, {
    headers: authHeaders(accessToken),
  });
}

export function getOrder(accessToken: string, orderId: string) {
  return apiRequest<SalesOrder>(`/salesOrders/${encodeURIComponent(orderId)}`, {
    headers: authHeaders(accessToken),
  });
}

export function createOrder(accessToken: string, input: CreateOrderInput) {
  return apiRequest<SalesOrder>("/salesOrders", {
    method: "POST",
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  });
}

export function updateOrderStatus(
  accessToken: string,
  orderId: string,
  status: OrderStatus,
) {
  return apiRequest<SalesOrder>(
    `/salesOrders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      headers: authHeaders(accessToken),
      body: JSON.stringify({ status }),
    },
  );
}

export function payOrder(accessToken: string, input: PayOrderInput) {
  return apiRequest<{
    id: string;
    orderId: string;
    tenantId: string;
    method: PaymentMethod;
    status: string;
    amount: number;
  }>("/payments/pay", {
    method: "POST",
    headers: authHeaders(accessToken),
    body: JSON.stringify(input),
  });
}
