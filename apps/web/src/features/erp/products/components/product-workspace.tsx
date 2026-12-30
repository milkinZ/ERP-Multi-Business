"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  TableActionButton,
  TableActionLink,
} from "@/components/data-display/table-actions";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/providers/preferences-provider";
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

const defaultFilters: ProductListFilters = {
  page: 1,
  limit: 10,
  search: "",
  status: "ALL",
};

function readProductFilters(search: string): ProductListFilters {
  const params = new URLSearchParams(search);
  const pageValue = Number(params.get("page"));
  const limitValue = Number(params.get("limit"));
  const statusValue = params.get("status");
  return {
    page:
      Number.isSafeInteger(pageValue) && pageValue > 0
        ? pageValue
        : defaultFilters.page,
    limit: [10, 20, 50].includes(limitValue)
      ? limitValue
      : defaultFilters.limit,
    search: (params.get("search") ?? "").trim().slice(0, 100),
    status:
      statusValue === "ACTIVE" || statusValue === "INACTIVE"
        ? statusValue
        : defaultFilters.status,
  };
}

function formatPrice(price: number, locale: "id" | "en") {
  return new Intl.NumberFormat(locale === "id" ? "id-ID" : "en-US", {
    maximumFractionDigits: 0,
  }).format(price);
}

function writeProductFilters(
  filters: ProductListFilters,
  method: "pushState" | "replaceState",
) {
  const url = new URL(window.location.href);
  const nextParams = new URLSearchParams(url.search);
  const values: Record<keyof ProductListFilters, string> = {
    page: String(filters.page),
    limit: String(filters.limit),
    search: filters.search,
    status: filters.status,
  };
  const defaults: Record<keyof ProductListFilters, string> = {
    page: String(defaultFilters.page),
    limit: String(defaultFilters.limit),
    search: defaultFilters.search,
    status: defaultFilters.status,
  };

  for (const key of Object.keys(values) as Array<keyof ProductListFilters>) {
    if (values[key] === defaults[key]) nextParams.delete(key);
    else nextParams.set(key, values[key]);
  }

  const nextSearch = nextParams.toString();
  if (nextSearch === url.search.slice(1)) return;
  url.search = nextSearch;
  window.history[method](window.history.state, "", url);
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
  const [filters, setFilters] = useState<ProductListFilters>(defaultFilters);
  const [filtersHydrated, setFiltersHydrated] = useState(false);
  const { locale } = usePreferences();
  const hasSyncedUrlRef = React.useRef(false);
  const replaceUrlOnNextSyncRef = React.useRef(false);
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
    enabled: Boolean(token && tenantId && canRead && filtersHydrated),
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
    if (query.data && filters.page > pageCount) {
      replaceUrlOnNextSyncRef.current = true;
      setFilters((current) => ({ ...current, page: pageCount }));
    }
  }, [filters.page, pageCount, query.data]);

  useEffect(() => {
    const initialFilters = readProductFilters(window.location.search);
    setFilters(initialFilters);
    setSearchInput(initialFilters.search);
    setFiltersHydrated(true);

    const onPopState = () => {
      const nextFilters = readProductFilters(window.location.search);
      setFilters(nextFilters);
      setSearchInput(nextFilters.search);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!filtersHydrated) return;
    const method = replaceUrlOnNextSyncRef.current
      ? "replaceState"
      : hasSyncedUrlRef.current
        ? "pushState"
        : "replaceState";
    replaceUrlOnNextSyncRef.current = false;
    writeProductFilters(filters, method);
    hasSyncedUrlRef.current = true;
  }, [filters, filtersHydrated]);

  if (!canRead)
    return (
      <UnavailableState
        title="Product access is restricted"
        description="Your current tenant session does not include the product.read permission."
      />
    );
  if (query.isPending)
    return (
      <Card
        as="div"
        className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6"
      >
        <div className="h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
        <div className="mt-3 h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
      </Card>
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
      <Card className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        {canCreate ? (
          <Button
            type="button"
            onClick={() => {
              setIsCreateOpen((open) => !open);
              setActionError(null);
            }}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {isCreateOpen ? "Close form" : "New product"}
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </Card>
      {isCreateOpen && canCreate ? (
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <SectionHeader title="Create product" />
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
                : "Loading stock policy…"}
            </p>
          )}
        </Card>
      ) : null}
      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-[var(--muted-foreground)]">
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
            <Input
              id="product-search"
              value={searchInput}
              maxLength={100}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search product, SKU, or description…"
              className="h-10 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
            />
            <Button
              type="submit"
              className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </Button>
          </form>
        </div>
        <div className="mt-3 grid gap-3 grid-cols-2">
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Status
            <Select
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
            </Select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Rows per page
            <Select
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
            </Select>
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
                <Table className="min-w-full text-left text-sm">
                  <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <TableRow>
                      {[
                        "Product",
                        "Outlet scope",
                        "SKU",
                        "Price",
                        "Stock policy / readiness",
                        "Status",
                        "Actions",
                      ].map((heading) => (
                        <TableHead
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {heading}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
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
                        <TableRow
                          key={product.id}
                          className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                        >
                          <TableCell className="px-4 py-4">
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
                          </TableCell>
                          <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                            {product.outletId ?? "All outlets"}
                          </TableCell>
                          <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                            {product.sku ?? "-"}
                          </TableCell>
                          <TableCell className="px-4 py-4 font-medium text-[var(--foreground)]">
                            {formatPrice(product.price, locale)}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            <div className="flex min-h-11 flex-col items-start justify-center gap-1">
                              <p className="leading-5">{policyLabel}</p>
                              {product.stockMode === "RECIPE" &&
                              recipeNeedsPublishing ? (
                                <Link
                                  className="text-xs font-medium leading-5 text-success hover:underline"
                                  href="/app/recipes"
                                >
                                  Publish draft recipe
                                </Link>
                              ) : product.stockMode === "RECIPE" &&
                                !recipeReady ? (
                                <Link
                                  className="text-xs font-medium leading-5 text-primary hover:underline"
                                  href="/app/recipes"
                                >
                                  Configure recipe
                                </Link>
                              ) : (
                                <StatusBadge
                                  tone={ready ? "success" : "danger"}
                                >
                                  {ready ? "Ready" : "Stock link invalid"}
                                </StatusBadge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-4">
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
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            {pendingDeleteProductId === product.id ? (
                              <div className="space-y-2">
                                <p className="text-xs text-[var(--muted-foreground)]">
                                  Deactivate {product.name}? Historical records
                                  and inventory will be retained.
                                </p>
                                <div className="flex gap-2">
                                  <TableActionButton
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      deleteMutation.mutate(product.id)
                                    }
                                    className="text-destructive"
                                  >
                                    {deleteMutation.isPending
                                      ? "Deleting…"
                                      : "Confirm"}
                                  </TableActionButton>
                                  <TableActionButton
                                    type="button"
                                    disabled={deleteMutation.isPending}
                                    onClick={() =>
                                      setPendingDeleteProductId(null)
                                    }
                                  >
                                    Cancel
                                  </TableActionButton>
                                </div>
                              </div>
                            ) : (
                              <div className="flex gap-3">
                                {canUpdate && canManageInCurrentOutlet ? (
                                  <TableActionLink
                                    href={`/app/products/${product.id}/edit`}
                                  >
                                    Edit
                                  </TableActionLink>
                                ) : null}
                                {canDelete &&
                                canManageInCurrentOutlet &&
                                product.isActive !== false ? (
                                  <TableActionButton
                                    type="button"
                                    onClick={() => {
                                      setPendingDeleteProductId(product.id);
                                      setActionError(null);
                                      setActionMessage(null);
                                    }}
                                    className="text-[var(--danger)]"
                                  >
                                    Delete
                                  </TableActionButton>
                                ) : null}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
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
                      <span>Price: {formatPrice(product.price, locale)}</span>
                      <span>Outlet: {product.outletId ?? "All outlets"}</span>
                    </div>
                    <div className="mt-3 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="leading-5 text-muted-foreground">
                        Stock policy: {policyLabel}
                      </span>
                      {product.stockMode === "RECIPE" &&
                      recipeNeedsPublishing ? (
                        <Link
                          href="/app/recipes"
                          className="leading-5 font-medium text-success hover:underline"
                        >
                          Publish draft recipe
                        </Link>
                      ) : product.stockMode === "RECIPE" && !recipeReady ? (
                        <Link
                          className="text-xs font-medium leading-5 text-primary hover:underline"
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
                            <TableActionButton
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(product.id)}
                              className="text-destructive"
                            >
                              {deleteMutation.isPending
                                ? "Deleting…"
                                : "Confirm"}
                            </TableActionButton>
                            <TableActionButton
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => setPendingDeleteProductId(null)}
                            >
                              Cancel
                            </TableActionButton>
                          </div>
                        </div>
                      ) : (
                        <>
                          {canUpdate && canManageInCurrentOutlet ? (
                            <TableActionLink
                              href={`/app/products/${product.id}/edit`}
                            >
                              Edit
                            </TableActionLink>
                          ) : null}
                          {canDelete &&
                          canManageInCurrentOutlet &&
                          product.isActive !== false ? (
                            <TableActionButton
                              type="button"
                              onClick={() => {
                                setPendingDeleteProductId(product.id);
                                setActionError(null);
                                setActionMessage(null);
                              }}
                              className="text-[var(--danger)]"
                            >
                              Remove
                            </TableActionButton>
                          ) : null}
                          <TableActionLink
                            href={`/app/products/${product.id}`}
                            className="ml-auto"
                          >
                            View details
                          </TableActionLink>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
            <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
              <span>{query.data.pagination.total} products</span>
              <Pagination
                page={filters.page}
                pageCount={pageCount}
                onPageChange={(page) =>
                  setFilters((current) => ({ ...current, page }))
                }
                disabled={query.isFetching}
              />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
