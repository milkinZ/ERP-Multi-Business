"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import {
  deleteProduct,
  getProductStockConfiguration,
  getProducts,
  productKeys,
  type ProductListFilters,
} from "@/features/erp/products/api/queries";
import { ProductForm } from "@/features/erp/products/components/product-form";

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    price,
  );
}

export function ProductWorkspace() {
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [pendingDeleteProductId, setPendingDeleteProductId] = useState<
    string | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState<ProductListFilters>({
    page: 1,
    limit: 10,
    search: "",
    status: "ALL",
  });
  const canRead = hasPermission(session, "product.read");
  const tenantId = session?.tenantId;
  const canCreate = hasPermission(session, "product.create");
  const canUpdate = hasPermission(session, "product.update");
  const canDelete = hasPermission(session, "product.delete");
  const outletId = session?.outletId;
  const stockConfiguration = useQuery({
    queryKey: tenantId
      ? ["products", tenantId, "stock-configuration"]
      : ["products", "stock-configuration", "unauthenticated"],
    queryFn: () => getProductStockConfiguration(token as string),
    enabled: Boolean(token && tenantId && canRead),
    staleTime: 5 * 60_000,
  });
  const query = useQuery({
    queryKey: tenantId
      ? productKeys.list(tenantId, filters, outletId)
      : ["products", "unauthenticated", filters],
    queryFn: () => getProducts(token as string, filters),
    enabled: Boolean(token && tenantId && canRead),
    placeholderData: (previousData) => previousData,
    staleTime: 60_000,
  });
  const pageCount = Math.max(1, query.data?.pagination.totalPages ?? 1);
  const statusLabel =
    filters.status === "ACTIVE"
      ? "Active"
      : filters.status === "INACTIVE"
        ? "Archived"
        : "All statuses";
  const deleteMutation = useMutation({
    mutationFn: (productId: string) => {
      if (!token) throw new Error("Authentication required");
      return deleteProduct(token, productId);
    },
    onSuccess: async () => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: productKeys.all(tenantId),
        });
      }
      setPendingDeleteProductId(null);
      setActionError(null);
      setActionMessage(
        "Product deactivated; its history and inventory are retained.",
      );
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to delete product.",
      );
    },
  });

  useEffect(() => {
    if (filters.page > pageCount) {
      setFilters((current) => ({ ...current, page: pageCount }));
    }
  }, [filters.page, pageCount]);

  if (!canRead)
    return (
      <UnavailableState
        title="Product access is restricted"
        description="Your current tenant session does not include the product.read permission."
      />
    );
  if (query.isPending)
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
        <div className="mt-3 h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
      </div>
    );
  if (query.isError) {
    const message =
      query.error instanceof ApiError && query.error.status === 403
        ? "Your session is not authorized to view products."
        : "The product API could not be reached. No placeholder records are shown.";
    return (
      <UnavailableState title="Unable to load products" description={message} />
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Product workspace
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Manage the tenant product catalog and stock readiness.
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => {
              setIsCreateOpen((open) => !open);
              setActionError(null);
            }}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {isCreateOpen ? "Close form" : "New product"}
          </button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </section>
      {isCreateOpen && canCreate ? (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <SectionHeader eyebrow="Catalog action" title="Create product" />
          {stockConfiguration.data ? (
            <ProductForm
              key="create-product"
              defaultStockMode={stockConfiguration.data.defaultStockMode}
              businessType={stockConfiguration.data.businessType}
              onCreated={() => {
                setIsCreateOpen(false);
                setActionMessage("Product created.");
              }}
            />
          ) : (
            <p
              role={stockConfiguration.isError ? "alert" : undefined}
              className="text-sm text-[var(--muted-foreground)]"
            >
              {stockConfiguration.isError
                ? "Stock policy configuration could not be loaded. Product creation is unavailable."
                : "Loading stock policy..."}
            </p>
          )}
        </section>
      ) : null}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Product catalog
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Search and manage the products available to this tenant.
            </p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters((current) => ({
                ...current,
                page: 1,
                search: searchInput.trim(),
              }));
            }}
          >
            <label className="sr-only" htmlFor="product-search">
              Search products
            </label>
            <input
              id="product-search"
              value={searchInput}
              maxLength={100}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search product, SKU, or description"
              className="h-10 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </button>
          </form>
        </div>
        <div className="mt-3 grid gap-3 grid-cols-2">
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Status
            <select
              aria-label="Product status"
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  page: 1,
                  status: event.target.value as ProductListFilters["status"],
                }))
              }
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Archived</option>
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Rows per page
            <select
              aria-label="Rows per page"
              value={filters.limit}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  page: 1,
                  limit: Number(event.target.value),
                }))
              }
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              {[10, 20, 50].map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </select>
          </label>
        </div>
        {actionError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
            {actionError}
          </p>
        ) : null}
        {actionMessage ? (
          <p
            role="status"
            className="mt-3 text-sm text-[var(--muted-foreground)]"
          >
            {actionMessage}
          </p>
        ) : null}
        {!query.data?.data.length ? (
          <div className="mt-4">
            <EmptyState
              title={
                filters.search ? "No matching products" : "No products found"
              }
              description={
                filters.search
                  ? `No ${statusLabel.toLowerCase()} products match your search.`
                  : `No ${statusLabel.toLowerCase()} products are available.`
              }
            />
          </div>
        ) : (
          <div className="mt-4">
            <section className="hidden overflow-hidden rounded-2xl border border-border md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <tr>
                      {[
                        "Product",
                        "Outlet scope",
                        "SKU",
                        "Price",
                        "Stock policy / readiness",
                        "Status",
                        "Actions",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.data.map((product) => {
                      const recipeReady = Boolean(
                        product.Recipe?.isActive &&
                        product.Recipe.publicationStatus === "PUBLISHED" &&
                        product.Recipe._count.RecipeItem > 0,
                      );
                      const recipeNeedsPublishing = Boolean(
                        product.Recipe?.isActive &&
                        product.Recipe.publicationStatus === "DRAFT" &&
                        product.Recipe._count.RecipeItem > 0,
                      );
                      const inventoryReady = Boolean(
                        product.InventoryItem?.isActive &&
                        product.InventoryItem.unit?.trim(),
                      );
                      const ready =
                        product.stockMode === "UNTRACKED" ||
                        (product.stockMode === "RECIPE"
                          ? recipeReady
                          : inventoryReady);
                      const policyLabel =
                        product.stockMode === "RECIPE"
                          ? "Recipe"
                          : product.stockMode === "INVENTORY_ITEM"
                            ? "Finished goods"
                            : "Untracked";
                      const canManageInCurrentOutlet =
                        !outletId || product.outletId === outletId;
                      return (
                        <tr
                          key={product.id}
                          className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                        >
                          <td className="px-4 py-4">
                            <Link
                              href={`/app/products/${product.id}`}
                              className="font-semibold text-foreground hover:underline"
                            >
                              {product.name}
                            </Link>
                            {product.description ? (
                              <p className="mt-1 max-w-sm truncate text-xs text-[var(--muted-foreground)]">
                                {product.description}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-4 text-[var(--muted-foreground)]">
                            {product.outletId ?? "All outlets"}
                          </td>
                          <td className="px-4 py-4 text-[var(--muted-foreground)]">
                            {product.sku ?? "-"}
                          </td>
                          <td className="px-4 py-4 font-medium text-[var(--foreground)]">
                            {formatPrice(product.price)}
                          </td>
                          <td className="px-4 py-4">
                            <p>{policyLabel}</p>
                            {product.stockMode === "RECIPE" &&
                              recipeNeedsPublishing ? (
                              <Link
                                className="mt-1 text-xs font-medium text-success hover:underline"
                                href="/app/recipes"
                              >
                                Publish draft recipe
                              </Link>
                            ) : product.stockMode === "RECIPE" &&
                              !recipeReady ? (
                              <Link
                                className="mt-1 text-xs font-medium text-primary hover:underline"
                                href="/app/recipes"
                              >
                                Configure recipe
                              </Link>
                            ) : (
                              <StatusBadge tone={ready ? "success" : "danger"}>
                                {ready ? "Ready" : "Stock link invalid"}
                              </StatusBadge>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <StatusBadge
                              tone={
                                product.isActive === false
                                  ? "neutral"
                                  : "success"
                              }
                            >
                              {product.isActive === false
                                ? "Inactive"
                                : "Active"}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-4">
                            {pendingDeleteProductId === product.id ? (
                              <div className="space-y-2">
                                <p className="text-xs text-[var(--muted-foreground)]">
                                  Deactivate {product.name}? Historical records
                                  and inventory will be retained.
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      deleteMutation.mutate(product.id)
                                    }
                                    className="inline-flex min-h-11 items-center rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-50"
                                  >
                                    {deleteMutation.isPending
                                      ? "Deleting…"
                                      : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      setPendingDeleteProductId(null)
                                    }
                                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex gap-3">
                                {canUpdate && canManageInCurrentOutlet ? (
                                  <Link
                                    href={`/app/products/${product.id}/edit`}
                                    className="text-xs font-semibold text-primary hover:underline"
                                  >
                                    Edit
                                  </Link>
                                ) : null}
                                {canDelete &&
                                  canManageInCurrentOutlet &&
                                  product.isActive !== false ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPendingDeleteProductId(product.id);
                                      setActionError(null);
                                      setActionMessage(null);
                                    }}
                                    className="text-xs font-semibold text-[var(--danger)] hover:cursor-pointer hover:underline"
                                  >
                                    Delete
                                  </button>
                                ) : null}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {query.data.data.map((product) => {
                const recipeReady = Boolean(
                  product.Recipe?.isActive &&
                  product.Recipe.publicationStatus === "PUBLISHED" &&
                  product.Recipe._count.RecipeItem > 0,
                );
                const recipeNeedsPublishing = Boolean(
                  product.Recipe?.isActive &&
                  product.Recipe.publicationStatus === "DRAFT" &&
                  product.Recipe._count.RecipeItem > 0,
                );
                const inventoryReady = Boolean(
                  product.InventoryItem?.isActive &&
                  product.InventoryItem.unit?.trim(),
                );
                const ready =
                  product.stockMode === "UNTRACKED" ||
                  (product.stockMode === "RECIPE"
                    ? recipeReady
                    : inventoryReady);
                const policyLabel =
                  product.stockMode === "RECIPE"
                    ? "Recipe"
                    : product.stockMode === "INVENTORY_ITEM"
                      ? "Finished goods"
                      : "Untracked";
                const canManageInCurrentOutlet =
                  !outletId || product.outletId === outletId;

                return (
                  <article
                    key={product.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors hover:border-[var(--primary)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--foreground)]">
                          {product.name}
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                          SKU: {product.sku ?? "-"}
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          product.isActive === false ? "neutral" : "success"
                        }
                      >
                        {product.isActive === false ? "Inactive" : "Active"}
                      </StatusBadge>
                    </div>
                    {product.description ? (
                      <p className="mt-3 line-clamp-2 text-xs text-[var(--muted-foreground)]">
                        {product.description}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--muted-foreground)]">
                      <span>Price: {formatPrice(product.price)}</span>
                      <span>Outlet: {product.outletId ?? "All outlets"}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-muted-foreground">
                        Stock policy: {policyLabel}
                      </span>
                      {product.stockMode === "RECIPE" &&
                        recipeNeedsPublishing ? (
                        <Link
                          href="/app/recipes"
                          className="font-medium text-success hover:underline"
                        >
                          Publish draft recipe
                        </Link>
                      ) : product.stockMode === "RECIPE" && !recipeReady ? (

                        <Link
                          className="mt-1 text-xs font-medium text-primary hover:underline"
                          href="/app/recipes"
                        >
                          Configure recipe
                        </Link>
                      ) : (
                        <StatusBadge tone={ready ? "success" : "danger"}>
                          {ready ? "Ready" : "Stock link invalid"}
                        </StatusBadge>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
                      {pendingDeleteProductId === product.id ? (
                        <div className="space-y-2">
                          <p className="text-xs text-[var(--muted-foreground)]">
                            Deactivate {product.name}? Historical records and
                            inventory will be retained.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(product.id)}
                              className="inline-flex min-h-11 items-center rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:opacity-50"
                            >
                              {deleteMutation.isPending
                                ? "Deleting…"
                                : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => setPendingDeleteProductId(null)}
                              className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {canUpdate && canManageInCurrentOutlet ? (
                            <Link
                              href={`/app/products/${product.id}/edit`}
                              className="text-xs font-semibold text-primary hover:underline"
                            >
                              Edit
                            </Link>
                          ) : null}
                          {canDelete &&
                            canManageInCurrentOutlet &&
                            product.isActive !== false ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeleteProductId(product.id);
                                setActionError(null);
                                setActionMessage(null);
                              }}
                              className="text-xs hover:cursor-pointer font-semibold text-[var(--danger)] hover:underline"
                            >
                              Remove
                            </button>
                          ) : null}
                          <Link
                            href={`/app/products/${product.id}`}
                            className="ml-auto text-xs font-semibold hover:underline"
                          >
                            View details
                          </Link>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
            <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
              <span>
                {query.data.pagination.total} products · Page {filters.page} of{" "}
                {pageCount}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={filters.page <= 1 || query.isFetching}
                  onClick={() =>
                    setFilters((current) => ({
                      ...current,
                      page: current.page - 1,
                    }))
                  }
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={filters.page >= pageCount || query.isFetching}
                  onClick={() =>
                    setFilters((current) => ({
                      ...current,
                      page: current.page + 1,
                    }))
                  }
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
