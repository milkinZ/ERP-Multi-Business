"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { API_BASE_URL, ApiError } from "@/lib/api/client";
import {
  getAllInventoryItems,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import { getProducts, productKeys } from "@/features/erp/products/api/queries";
import { RecipeForm } from "@/features/erp/recipes/components/recipe-form";
import { SearchableCombobox } from "@/features/erp/recipes/components/searchable-combobox";
import {
  archiveRecipe,
  getRecipes,
  recipeKeys,
} from "@/features/erp/recipes/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

export function RecipeWorkspace() {
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const outletId = session?.outletId;
  const canRead = hasPermission(session, "recipe.read");
  const canCreate = hasPermission(session, "recipe.create");
  const canUpdate = hasPermission(session, "recipe.update");
  const canReadProducts = hasPermission(session, "product.read");
  const canReadInventoryItems = hasPermission(session, "inventory.read");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [recipePage, setRecipePage] = useState(1);
  const [recipeSearchDraft, setRecipeSearchDraft] = useState("");
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeStatus, setRecipeStatus] = useState<
    "ACTIVE" | "ARCHIVED" | "ALL"
  >("ALL");
  const [publicationStatus, setPublicationStatus] = useState<
    "DRAFT" | "PUBLISHED" | "ALL"
  >("ALL");
  const [ingredientFilterId, setIngredientFilterId] = useState("");
  const [sortBy, setSortBy] = useState<
    "productName" | "sku" | "ingredientCount" | "createdAt"
  >("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [actionError, setActionError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const catalogQuery = {
    page: recipePage,
    limit: 20,
    status: recipeStatus,
    publicationStatus,
    ...(recipeSearch ? { search: recipeSearch } : {}),
    ...(ingredientFilterId ? { ingredientId: ingredientFilterId } : {}),
    sortBy,
    sortOrder,
  };

  const productsQuery = useQuery({
    queryKey: tenantId
      ? productKeys.scoped(tenantId, outletId)
      : ["products", "unauthenticated"],
    queryFn: () => getProducts(token as string),
    enabled: Boolean(token && tenantId && canRead && canReadProducts),
    staleTime: 60_000,
  });
  const recipeItemsQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.all(tenantId)
      : ["inventory", "unauthenticated", "recipe-items"],
    queryFn: () => getAllInventoryItems(token as string, { status: "ACTIVE" }),
    enabled: Boolean(token && tenantId && canRead && canReadInventoryItems),
    staleTime: 60_000,
  });
  const recipesQuery = useQuery({
    queryKey: tenantId
      ? recipeKeys.list(tenantId, {
        ...catalogQuery,
      })
      : ["recipes", "unauthenticated", "list"],
    queryFn: () => getRecipes(token as string, catalogQuery),
    enabled: Boolean(token && tenantId && canRead),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  useEffect(() => {
    if (!token || !tenantId) return;
    const socket = io(`${API_BASE_URL}/ws`, {
      auth: { token },
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      reconnection: true,
    });
    const refreshRecipes = () => {
      void queryClient.invalidateQueries({
        queryKey: ["recipes", tenantId],
      });
    };
    socket.on("recipe.changed", refreshRecipes);
    return () => {
      socket.off("recipe.changed", refreshRecipes);
      socket.disconnect();
    };
  }, [queryClient, tenantId, token]);
  const archiveMutation = useMutation({
    mutationFn: (productId: string) => {
      if (!token) throw new Error("Authentication required");
      return archiveRecipe(token, productId);
    },
    retry: 0,
    onSuccess: async (updated) => {
      setActionError(null);
      if (!tenantId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recipes", tenantId] }),
        queryClient.invalidateQueries({
          queryKey: recipeKeys.byProduct(tenantId, updated.productId),
        }),
      ]);
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to update recipe state",
      );
    },
  });

  if (!canRead)
    return (
      <UnavailableState
        title="Recipe access is restricted"
        description="Your current tenant session does not include the recipe.read permission."
      />
    );
  if (!canReadProducts || !canReadInventoryItems)
    return (
      <UnavailableState
        title="Recipe dependencies are restricted"
        description="Recipe composition requires access to products and inventory items. The current session does not include all required read permissions."
      />
    );
  if (productsQuery.isPending || recipeItemsQuery.isPending)
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  if (productsQuery.isError || recipeItemsQuery.isError) {
    const forbidden = [productsQuery.error, recipeItemsQuery.error].some(
      (error) => error instanceof ApiError && error.status === 403,
    );
    return (
      <UnavailableState
        title="Unable to load recipe dependencies"
        description={
          forbidden
            ? "Your session is not authorized to read the products or inventory items required by Recipes."
            : "The Products or Inventory API could not be reached. No recipe data is shown."
        }
      />
    );
  }

  const products = productsQuery.data ?? [];
  const inventoryItems = recipeItemsQuery.data ?? [];
  const recipeInventoryItems = inventoryItems.filter(
    (item) => item.type === "INGREDIENT" || item.type === "SUPPLY",
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Recipe workspace
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Manage the tenant recipe catalog and create product compositions.
            </p>
          </div>
        </div>
        {canCreate ? (
          <button
            type="button"
            disabled={!products.length || !recipeInventoryItems.length}
            onClick={() => setIsCreateOpen((open) => !open)}
            className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCreateOpen ? "Close form" : "New recipe"}
          </button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </section>

      {isCreateOpen && canCreate ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <SectionHeader eyebrow="Composition action" title="Create recipe" />
          <RecipeForm
            products={products}
            inventoryItems={recipeInventoryItems}
            onCreated={(productId) => {
              setIsCreateOpen(false);
              router.push(`/app/recipes/${productId}`);
            }}
          />
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Recipe catalog
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Browse recipes registered for products in this tenant.
            </p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setRecipePage(1);
              setRecipeSearch(recipeSearchDraft.trim());
            }}
          >
            <label className="sr-only" htmlFor="recipe-search">
              Search recipes
            </label>
            <input
              id="recipe-search"
              value={recipeSearchDraft}
              onChange={(event) => setRecipeSearchDraft(event.target.value)}
              maxLength={100}
              placeholder="Search product or SKU"
              className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </button>
          </form>
        </div>
        <div className="mt-3 grid gap-3 grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-medium text-muted-foreground">
            Recipe status
            <select
              value={recipeStatus}
              onChange={(event) => {
                setRecipeStatus(event.target.value as typeof recipeStatus);
                setRecipePage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Publication
            <select
              value={publicationStatus}
              onChange={(event) => {
                setPublicationStatus(
                  event.target.value as typeof publicationStatus,
                );
                setRecipePage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="ALL">All</option>
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
            </select>
          </label>
          <div className="text-xs font-medium text-muted-foreground">
            Recipe item
            <div className="mt-1 text-foreground">
              <SearchableCombobox
                label="Recipe item"
                placeholder="All recipe items"
                items={recipeInventoryItems.map((item) => ({
                  id: item.id,
                  label: item.name,
                }))}
                value={ingredientFilterId}
                onChange={(value) => {
                  setIngredientFilterId(value);
                  setRecipePage(1);
                }}
              />
            </div>
          </div>
          <label className="text-xs font-medium text-muted-foreground">
            Sort by
            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as typeof sortBy);
                setRecipePage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="createdAt">Created</option>
              <option value="productName">Product</option>
              <option value="sku">SKU</option>
              <option value="ingredientCount">Recipe item count</option>
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">
            Direction
            <select
              value={sortOrder}
              onChange={(event) => {
                setSortOrder(event.target.value as typeof sortOrder);
                setRecipePage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </label>
        </div>
        {recipesQuery.isPending ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Loading recipe catalog...
          </p>
        ) : recipesQuery.isError ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Unable to load the tenant-scoped recipe catalog.
          </p>
        ) : !recipesQuery.data?.data.length ? (
          <div className="mt-4">
            <EmptyState
              title="No recipes found"
              description="No recipes match the current search and filters."
            />
          </div>
        ) : (
          <>
            <section className="mt-4 hidden overflow-hidden rounded-2xl border border-border md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      {[
                        "Product",
                        "SKU",
                        "Ingredients",
                        "Status",
                        "Publication",
                        "Created",
                        "Action",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {recipesQuery.data.data.map((entry) => (
                      <tr key={entry.id} className="border-t border-border">
                        <td className="px-4 py-3 font-medium">
                          <Link
                            href={`/app/recipes/${entry.productId}`}
                            className="hover:underline"
                          >
                            {entry.Product.name}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {entry.Product.sku ?? "-"}
                        </td>
                        <td className="px-4 py-3">{entry._count.RecipeItem}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={entry.isActive ? "success" : "neutral"}
                          >
                            {entry.isActive ? "Active" : "Archived"}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={
                              entry.publicationStatus === "PUBLISHED"
                                ? "success"
                                : "neutral"
                            }
                          >
                            {entry.publicationStatus === "PUBLISHED"
                              ? "Published"
                              : "Draft"}
                          </StatusBadge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {new Date(entry.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {canUpdate ? (
                              <>
                                <Link
                                  href={`/app/recipes/${entry.productId}/edit`}
                                  className="text-xs font-semibold text-primary hover:underline"
                                >
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  disabled={
                                    !entry.isActive || archiveMutation.isPending
                                  }
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        "Archive this recipe? Existing order snapshots and inventory history will remain unchanged.",
                                      )
                                    ) {
                                      archiveMutation.mutate(entry.productId);
                                    }
                                  }}
                                  className="font-semibold text-destructive hover:cursor-pointer hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  Archive
                                </button>
                              </>
                            ) : (
                              <Link
                                href={`/app/recipes/${entry.productId}`}
                                className="font-semibold text-primary hover:underline"
                              >
                                View
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {recipesQuery.data.data.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--foreground)]">
                        {entry.Product.name}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                        SKU: {entry.Product.sku ?? "-"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={entry.isActive ? "success" : "neutral"}
                      >
                        {entry.isActive ? "Active" : "Archived"}
                      </StatusBadge>
                      <StatusBadge
                        tone={
                          entry.publicationStatus === "PUBLISHED"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {entry.publicationStatus === "PUBLISHED"
                          ? "Published"
                          : "Draft"}
                      </StatusBadge>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {entry._count.RecipeItem} ingredients
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-[var(--muted-foreground)]">
                    Created {new Date(entry.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-3 border-t border-border pt-3 flex flex-wrap gap-3">
                    {canUpdate ? (
                      <>
                        <Link
                          href={`/app/recipes/${entry.productId}/edit`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={
                            !entry.isActive || archiveMutation.isPending
                          }
                          onClick={() => {
                            if (
                              window.confirm(
                                "Archive this recipe? Existing order snapshots and inventory history will remain unchanged.",
                              )
                            ) {
                              archiveMutation.mutate(entry.productId);
                            }
                          }}
                          className="text-xs hover:cursor-pointer font-semibold text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Archive
                        </button>
                      </>
                    ) : (
                      <Link
                        href={`/app/recipes/${entry.productId}`}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View
                      </Link>
                    )}
                    <Link
                      href={`/app/recipes/${entry.productId}`}
                      className="ml-auto text-xs font-semibold hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                </article>
              ))}
            </section>
            <div className="mt-4 flex flex-col items-start justify-between gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center">
              <span className="text-muted-foreground">
                {recipesQuery.data.pagination.total} recipe
                {recipesQuery.data.pagination.total === 1 ? "" : "s"} · Page{" "}
                {recipesQuery.data.pagination.page} of{" "}
                {Math.max(recipesQuery.data.pagination.totalPages, 1)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={recipePage <= 1 || recipesQuery.isFetching}
                  onClick={() => setRecipePage((page) => page - 1)}
                  className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={
                    recipePage >= recipesQuery.data.pagination.totalPages ||
                    recipesQuery.isFetching
                  }
                  onClick={() => setRecipePage((page) => page + 1)}
                  className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {!products.length ? (
        <EmptyState
          title="No products available"
          description="Recipes require a product, and the Products API returned no records for this tenant."
        />
      ) : null}
      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}
    </div>
  );
}
