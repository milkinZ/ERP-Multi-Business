"use client";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Card } from "@/components/ui/card";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import {
  EmptyState,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { getProduct, productKeys } from "@/features/erp/products/api/queries";
import { useAuthStore } from "@/stores/auth.store";
import { usePreferences } from "@/providers/preferences-provider";

function formatPrice(
  price: number,
  currencyCode: string | null | undefined,
  locale: "id" | "en",
) {
  const amount = new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    maximumFractionDigits: 0,
  }).format(price);
  const normalizedCurrencyCode = currencyCode?.trim();
  return normalizedCurrencyCode
    ? `${normalizedCurrencyCode} ${amount}`
    : amount;
}

function formatDate(value: string | undefined, locale: "id" | "en") {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatQuantity(quantity: number, locale: "id" | "en") {
  return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    maximumFractionDigits: 4,
  }).format(quantity);
}

export default function ProductDetailPage() {
  const { locale } = usePreferences();
  const params = useParams<{ productId: string }>();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const outletId = session?.outletId;
  const canRead = hasPermission(session, "product.read");
  const canUpdate = hasPermission(session, "product.update");
  const query = useQuery({
    queryKey: tenantId
      ? productKeys.detail(tenantId, params.productId, outletId)
      : ["products", "unauthenticated", params.productId],
    queryFn: () => getProduct(token as string, params.productId),
    enabled: Boolean(token && tenantId && canRead && params.productId),
    staleTime: 60_000,
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Product access is restricted"
        description="Your current tenant session does not include the product.read permission."
      />
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
        <div className="h-48 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <UnavailableState
        title="Unable to load product"
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? "This product was not found in the current tenant."
            : "The product detail API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Product not found"
        description="The API returned no product record for this route."
      />
    );
  }

  const product = query.data;
  const recipe = product.Recipe;
  const recipeReady = Boolean(recipe?.isActive && recipe._count.RecipeItem > 0);
  const inventoryReady = Boolean(
    product.InventoryItem?.isActive && product.InventoryItem.unit?.trim(),
  );
  const readiness =
    product.stockMode === "UNTRACKED"
      ? {
          value: "Ready",
          detail: "No stock link is required for this product.",
          tone: "success" as const,
        }
      : product.stockMode === "RECIPE"
        ? {
            value: recipeReady ? "Recipe ready" : "Recipe needed",
            detail: recipeReady
              ? `${recipe?._count.RecipeItem} ingredients are configured.`
              : "Add an active recipe with at least one ingredient.",
            tone: recipeReady ? ("success" as const) : ("warning" as const),
          }
        : {
            value: inventoryReady ? "Inventory ready" : "Inventory needed",
            detail: inventoryReady
              ? `Tracked in ${product.InventoryItem?.unit}.`
              : "Link an active inventory item with a unit.",
            tone: inventoryReady ? ("success" as const) : ("warning" as const),
          };
  const stockPolicy =
    product.stockMode === "RECIPE"
      ? "Recipe-based"
      : product.stockMode === "INVENTORY_ITEM"
        ? "Finished goods"
        : "Untracked";

  return (
    <div className="space-y-6">
      <PageHeader
        title={product.name}
        description="Product identity, pricing, inventory or recipe setup, and Kitchen routing."
        actions={
          <>
            <StatusBadge
              tone={product.isActive === false ? "neutral" : "success"}
            >
              {product.isActive === false ? "Archived" : "Active"}
            </StatusBadge>
            {canUpdate && (!outletId || product.outletId === outletId) ? (
              <Link
                href={`/app/products/${product.id}/edit`}
                className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Edit product
              </Link>
            ) : null}
            <Link
              href="/app/products"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to products
            </Link>
          </>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Unit price"
          value={formatPrice(
            product.price,
            product.Tenant?.currencyCode,
            locale,
          )}
          detail={
            product.Tenant?.currencyCode
              ? "Tenant base currency"
              : "Tenant base currency has not been configured"
          }
          tone="info"
        />
        <MetricCard
          title="Stock policy"
          value={stockPolicy}
          detail="Determines how this product becomes ready to sell."
          tone="neutral"
        />
        <MetricCard
          title="Operational readiness"
          value={readiness.value}
          detail={readiness.detail}
          tone={readiness.tone}
        />
      </section>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader title="Product information" />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              SKU
            </dt>
            <dd className="mt-1 break-words text-sm font-semibold text-[var(--foreground)]">
              {product.sku || "Not assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Product ID
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {product.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Created
            </dt>
            <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
              {formatDate(product.createdAt, locale)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Outlet scope
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {product.outletId || "All outlets (tenant-wide)"}
            </dd>
          </div>
        </dl>
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <h3 className="text-xs font-medium text-[var(--muted-foreground)]">
            Description
          </h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
            {product.description?.trim() || "No description has been added."}
          </p>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader title="Inventory" />
          {product.stockMode !== "INVENTORY_ITEM" ? (
            <p className="text-sm leading-6 text-[var(--muted-foreground)]">
              This product uses {stockPolicy.toLowerCase()} tracking and does
              not require a finished-goods inventory item.
            </p>
          ) : product.InventoryItem ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Inventory item
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                  {product.InventoryItem.name || "Unnamed item"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Inventory code
                </dt>
                <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
                  {product.InventoryItem.code || "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--muted-foreground)]">Unit</dt>
                <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
                  {product.InventoryItem.unit || "Not configured"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Inventory status
                </dt>
                <dd className="mt-1">
                  <StatusBadge
                    tone={
                      product.InventoryItem.isActive ? "success" : "warning"
                    }
                  >
                    {product.InventoryItem.isActive ? "Active" : "Inactive"}
                  </StatusBadge>
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Inventory item ID
                </dt>
                <dd className="mt-1 break-all text-xs text-[var(--foreground)]">
                  {product.InventoryItem.id}
                </dd>
              </div>
            </dl>
          ) : (
            <EmptyState
              title="Inventory item is not linked"
              description="This product is configured to track finished goods, but no inventory item is connected."
            />
          )}
        </Card>

        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader title="Ingredients" />
          {product.stockMode !== "RECIPE" ? (
            <p className="text-sm leading-6 text-[var(--muted-foreground)]">
              A recipe is not required for this stock policy.
            </p>
          ) : !recipe ? (
            <EmptyState
              title="Recipe not configured"
              description="Add a recipe and its ingredients to calculate ingredient consumption when this product is sold."
            />
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge tone={recipe.isActive ? "success" : "warning"}>
                  {recipe.isActive ? "Active recipe" : "Archived recipe"}
                </StatusBadge>
                <span className="text-[var(--muted-foreground)]">
                  Revision {recipe.revision} · {recipe._count.RecipeItem}{" "}
                  ingredients
                </span>
              </div>
              {recipe.RecipeItem?.length ? (
                <div className="overflow-x-auto">
                  <Table className="min-w-full text-left text-sm">
                    <TableHeader className="text-xs text-[var(--muted-foreground)]">
                      <TableRow>
                        <TableHead className="pb-2 pr-4 font-medium">
                          Ingredient
                        </TableHead>
                        <TableHead className="pb-2 pr-4 font-medium">
                          Quantity
                        </TableHead>
                        <TableHead className="pb-2 font-medium">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recipe.RecipeItem.map((item) => (
                        <TableRow
                          key={item.id}
                          className="border-t border-[var(--border)]"
                        >
                          <TableCell className="py-3 pr-4">
                            <span className="font-medium text-[var(--foreground)]">
                              {item.InventoryItem.name}
                            </span>
                            <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                              {item.InventoryItem.code}
                            </span>
                          </TableCell>
                          <TableCell className="py-3 pr-4 text-[var(--foreground)]">
                            {formatQuantity(item.quantity, locale)}{" "}
                            {item.unit || item.InventoryItem.unit || ""}
                          </TableCell>
                          <TableCell className="py-3">
                            <StatusBadge
                              tone={
                                item.InventoryItem.isActive
                                  ? "success"
                                  : "warning"
                              }
                            >
                              {item.InventoryItem.isActive
                                ? "Available"
                                : "Inactive"}
                            </StatusBadge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  title="No ingredients added"
                  description="The recipe exists, but it does not contain any ingredients yet."
                />
              )}
            </>
          )}
          {product.stockMode === "RECIPE" ? (
            <Link
              href="/app/recipes"
              className="mt-4 inline-flex text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              Manage recipes
            </Link>
          ) : null}
        </Card>
      </div>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader title="Kitchen routing" />
        <dl className="mb-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[var(--muted-foreground)]">
              Routed category
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {product.kitchenCategory || "No category assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted-foreground)]">
              Preparation target
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {product.kitchenPrepTimeMinutes
                ? `${product.kitchenPrepTimeMinutes} minutes`
                : "No timer configured"}
            </dd>
          </div>
        </dl>
        <p className="mb-4 text-sm leading-6 text-[var(--muted-foreground)]">
          New order items use this category and preparation target to route to a
          Kitchen station and track preparation time.
        </p>
      </Card>
    </div>
  );
}
