import { apiRequest } from "@/lib/api/client";

export type ProductStockMode = "INVENTORY_ITEM" | "RECIPE" | "UNTRACKED";

export type Product = {
  id: string;
  name: string;
  description?: string | null;
  sku?: string | null;
  kitchenCategory?: string | null;
  kitchenPrepTimeMinutes?: number | null;
  price: number;
  isActive?: boolean;
  tenantId?: string;
  outletId?: string | null;
  inventoryItemId?: string | null;
  stockMode: ProductStockMode;
  Tenant?: { currencyCode: string | null };
  InventoryItem?: {
    id: string;
    code?: string;
    name?: string;
    description?: string | null;
    type?: string;
    isActive: boolean;
    unit: string | null;
  } | null;
  Recipe?: {
    id: string;
    isActive: boolean;
    publicationStatus: "DRAFT" | "PUBLISHED";
    revision: number;
    _count: { RecipeItem: number };
    createdAt?: string;
    updatedAt?: string;
    RecipeItem?: Array<{
      id: string;
      quantity: number;
      unit: string | null;
      InventoryItem: {
        id: string;
        code: string;
        name: string;
        unit: string | null;
        isActive: boolean;
      };
    }>;
  } | null;
  createdAt?: string;
};

export type CreateProductInput = {
  name: string;
  description?: string;
  sku?: string;
  kitchenCategory?: string;
  kitchenPrepTimeMinutes?: number;
  price: number;
  stockMode: ProductStockMode;
  inventoryUnit?: string;
  outletId?: string | null;
};

export type UpdateProductInput = {
  name?: string;
  description?: string | null;
  sku?: string | null;
  outletId?: string | null;
  kitchenCategory?: string | null;
  kitchenPrepTimeMinutes?: number | null;
  price?: number;
};

export type ProductListFilters = {
  page: number;
  limit: number;
  search: string;
  status: "ACTIVE" | "INACTIVE" | "ALL";
};

export type ProductListResponse = {
  data: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type ProductStockConfiguration = {
  businessType: string;
  defaultStockMode: ProductStockMode;
};

const authHeaders = (accessToken: string) => ({
  Authorization: ["Bearer", accessToken].join(" "),
});

export const productKeys = {
  all: (tenantId: string) => ["products", tenantId] as const,
  scoped: (tenantId: string, outletId?: string | null) =>
    ["products", tenantId, "scope", outletId ?? null] as const,
  list: (
    tenantId: string,
    filters: ProductListFilters,
    outletId?: string | null,
  ) => [...productKeys.scoped(tenantId, outletId), "list", filters] as const,
  detail: (tenantId: string, productId: string, outletId?: string | null) =>
    [...productKeys.scoped(tenantId, outletId), productId] as const,
};

export function getProducts(accessToken: string): Promise<Product[]>;
export function getProducts(
  accessToken: string,
  filters: ProductListFilters,
): Promise<ProductListResponse>;
export function getProducts(accessToken: string, filters?: ProductListFilters) {
  if (!filters) {
    return apiRequest<Product[]>("/products", {
      headers: authHeaders(accessToken),
    });
  }

  const params = new URLSearchParams({
    page: String(filters.page),
    limit: String(filters.limit),
    status: filters.status,
  });
  if (filters.search) params.set("search", filters.search);

  return apiRequest<ProductListResponse>(`/products?${params.toString()}`, {
    headers: authHeaders(accessToken),
  });
}

export function getProductStockConfiguration(accessToken: string) {
  return apiRequest<ProductStockConfiguration>(
    "/products/stock-configuration",
    {
      headers: authHeaders(accessToken),
    },
  );
}

export function getProduct(accessToken: string, productId: string) {
  return apiRequest<Product>(`/products/${encodeURIComponent(productId)}`, {
    headers: authHeaders(accessToken),
  });
}

export function createProduct(accessToken: string, input: CreateProductInput) {
  return apiRequest<Product>("/products", {
    method: "POST",
    headers: {
      ...authHeaders(accessToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export function updateProduct(
  accessToken: string,
  productId: string,
  input: UpdateProductInput,
) {
  return apiRequest<Product>(`/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: {
      ...authHeaders(accessToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
}

export function deleteProduct(accessToken: string, productId: string) {
  return apiRequest<{ id: string; isActive: false }>(
    `/products/${encodeURIComponent(productId)}`,
    {
      method: "DELETE",
      headers: authHeaders(accessToken),
    },
  );
}

export function updateProductKitchenSettings(
  accessToken: string,
  productId: string,
  input: {
    kitchenCategory: string | null;
    kitchenPrepTimeMinutes: number | null;
  },
) {
  return apiRequest<Product>(
    `/products/${encodeURIComponent(productId)}/kitchen-settings`,
    {
      method: "PATCH",
      headers: {
        ...authHeaders(accessToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    },
  );
}
