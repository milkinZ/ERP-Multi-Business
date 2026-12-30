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
import { Button } from "@/components/ui/button";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  EmptyState,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { getProducts, productKeys } from "@/features/erp/products/api/queries";
import {
  archiveRecipe,
  duplicateRecipe,
  getRecipeByProduct,
  getRecipeCost,
  recipeKeys,
  restoreRecipe,
  setRecipePublication,
} from "@/features/erp/recipes/api/queries";
import { SearchableCombobox } from "@/features/erp/recipes/components/searchable-combobox";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

function formatQuantity(quantity: number) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(
    quantity,
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatCost(value: number | null, currencyCode: string | null) {
  if (value === null) return "Unavailable";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: currencyCode || "IDR",
    maximumFractionDigits: 2,
  }).format(value);
}

export default function RecipeDetailPage() {
  const params = useParams<{ productId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "recipe.read");
  const canCreate = hasPermission(session, "recipe.create");
  const canUpdate = hasPermission(session, "recipe.update");
  const canReadProducts = hasPermission(session, "product.read");
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [duplicateTargetId, setDuplicateTargetId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: tenantId
      ? recipeKeys.byProduct(tenantId, params.productId)
      : ["recipes", "unauthenticated", params.productId],
    queryFn: () => getRecipeByProduct(token as string, params.productId),
    enabled: Boolean(token && tenantId && canRead && params.productId),
    staleTime: 30_000,
  });
  const productsQuery = useQuery({
    queryKey: tenantId
      ? productKeys.scoped(tenantId, session?.outletId)
      : ["products", "unauthenticated"],
    queryFn: () => getProducts(token as string),
    enabled: Boolean(
      token &&
        tenantId &&
        canCreate &&
        canReadProducts &&
        isDuplicateOpen &&
        query.data?.isActive,
    ),
    staleTime: 60_000,
  });
  const costQuery = useQuery({
    queryKey:
      tenantId && params.productId
        ? recipeKeys.cost(tenantId, params.productId)
        : ["recipes", "unauthenticated", params.productId, "cost"],
    queryFn: () => getRecipeCost(token as string, params.productId),
    enabled: Boolean(
      token && tenantId && canRead && params.productId && query.data?.isActive,
    ),
    staleTime: 30_000,
  });
  const statusMutation = useMutation({
    mutationFn: ({
      action,
      productId,
    }: {
      action: "archive" | "restore";
      productId: string;
    }) => {
      if (!token) throw new Error("Authentication required");
      return action === "archive"
        ? archiveRecipe(token, productId)
        : restoreRecipe(token, productId);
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
        cause instanceof Error ? cause.message : "Unable to update recipe state",
      );
    },
  });
  const publicationMutation = useMutation({
    mutationFn: ({
      productId,
      publicationStatus,
      expectedRevision,
    }: {
      productId: string;
      publicationStatus: "DRAFT" | "PUBLISHED";
      expectedRevision: number;
    }) => {
      if (!token) throw new Error("Authentication required");
      return setRecipePublication(
        token,
        productId,
        publicationStatus,
        expectedRevision,
      );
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
        queryClient.invalidateQueries({ queryKey: ["inventory", tenantId] }),
      ]);
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to publish recipe",
      );
    },
  });
  const duplicateMutation = useMutation({
    mutationFn: (targetProductId: string) => {
      if (!token || !params.productId || !targetProductId) {
        throw new Error("Choose a target product");
      }
      return duplicateRecipe(token, params.productId, targetProductId);
    },
    retry: 0,
    onSuccess: async (created) => {
      setActionError(null);
      setDuplicateTargetId("");
      setIsDuplicateOpen(false);
      if (tenantId) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["recipes", tenantId] }),
          queryClient.invalidateQueries({
            queryKey: recipeKeys.byProduct(tenantId, created.productId),
          }),
          queryClient.invalidateQueries({ queryKey: ["products", tenantId] }),
        ]);
      }
      router.push(`/app/recipes/${created.productId}`);
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to duplicate recipe",
      );
    },
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Recipe access is restricted"
        description="Your current tenant session does not include the recipe.read permission."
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
        title="Unable to load recipe"
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? "This recipe was not found in the current tenant."
            : "The recipe detail API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Recipe not found"
        description="The API returned no recipe for this product."
      />
    );
  }

  const recipe = query.data;
  const cost = costQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / composition / recipe detail"
        title={recipe.Product.name}
        description="Recipe composition, publication state, and inventory-valuation cost estimate."
        actions={
          <>
            <StatusBadge tone={recipe.isActive ? "success" : "neutral"}>
              {recipe.isActive ? "Active" : "Archived"}
            </StatusBadge>
            {canUpdate && recipe.isActive ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={publicationMutation.isPending}
                  onClick={() =>
                    publicationMutation.mutate({
                      productId: recipe.productId,
                      publicationStatus:
                        recipe.publicationStatus === "PUBLISHED"
                          ? "DRAFT"
                          : "PUBLISHED",
                      expectedRevision: recipe.revision,
                    })
                  }
                  className="rounded-xl hover:cursor-pointer border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
                >
                  {recipe.publicationStatus === "PUBLISHED"
                    ? "Unpublish"
                    : "Publish"}
                </Button>
                {canCreate && canReadProducts ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDuplicateOpen((open) => !open)}
                    className="rounded-xl hover:cursor-pointer border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
                  >
                    {isDuplicateOpen ? "Close duplicate" : "Duplicate"}
                  </Button>
                ) : null}
                <Link
                  href={`/app/recipes/${recipe.productId}/edit`}
                  className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                >
                  Edit recipe
                </Link>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={statusMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Archive this recipe? Existing order snapshots and inventory history will remain unchanged.",
                      )
                    ) {
                      statusMutation.mutate({
                        action: "archive",
                        productId: recipe.productId,
                      });
                    }
                  }}
                  className="rounded-xl hover:cursor-pointer border border-destructive/30 px-4 py-2 text-sm font-semibold text-destructive hover:bg-[var(--muted)] disabled:opacity-50"
                >
                  Archive
                </Button>
              </>
            ) : canUpdate ? (
              <Button
                type="button"
                variant="outline"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    action: "restore",
                    productId: recipe.productId,
                  })
                }
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                Restore recipe
              </Button>
            ) : null}
            <Link
              href="/app/recipes"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to recipes
            </Link>
          </>
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      {isDuplicateOpen && canCreate && canReadProducts && recipe.isActive ? (
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader
            eyebrow="Composition action"
            title="Duplicate recipe"
          />
          {productsQuery.isPending ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Loading eligible products...
            </p>
          ) : productsQuery.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Unable to load products for recipe duplication.
            </p>
          ) : (
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                duplicateMutation.mutate(duplicateTargetId);
              }}
            >
              <label className="flex-1 text-sm font-medium text-[var(--foreground)]">
                Copy composition to an active product without a recipe
                <div className="mt-2">
                  <SearchableCombobox
                    label="Target product"
                    placeholder="Select target product"
                    items={(productsQuery.data ?? [])
                      .filter(
                        (product) =>
                          product.id !== recipe.productId && product.isActive,
                      )
                      .map((product) => ({
                        id: product.id,
                        label: product.name,
                        description: product.sku,
                      }))}
                    value={duplicateTargetId}
                    onChange={setDuplicateTargetId}
                    ariaInvalid={!duplicateTargetId}
                  />
                </div>
              </label>
              <Button
                type="submit"
                disabled={
                  !duplicateTargetId ||
                  duplicateMutation.isPending ||
                  !(productsQuery.data ?? []).some(
                    (product) =>
                      product.id === duplicateTargetId && product.isActive,
                  )
                }
                className="rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {duplicateMutation.isPending
                  ? "Duplicating..."
                  : "Create draft copy"}
              </Button>
              <p className="text-xs text-[var(--muted-foreground)]">
                Existing target recipes are never overwritten.
              </p>
            </form>
          )}
        </Card>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Publication"
          value={recipe.publicationStatus === "PUBLISHED" ? "Published" : "Draft"}
          detail="Only published recipes are used for new order snapshots."
          tone={recipe.publicationStatus === "PUBLISHED" ? "success" : "warning"}
        />
        <MetricCard
          title="Revision"
          value={String(recipe.revision)}
          detail={`${recipe.RecipeItem.length} recipe items`}
          tone="info"
        />
        <MetricCard
          title="Estimated cost"
          value={
            !recipe.isActive || costQuery.isError
              ? "Unavailable"
              : costQuery.isPending
                ? "Loading"
                : formatCost(cost?.totalCost ?? null, cost?.currencyCode ?? null)
          }
          detail={
            !recipe.isActive
              ? "Cost estimates are available only for active recipes."
              : costQuery.isError
                ? "The inventory valuation service could not return a cost estimate."
                : cost?.status === "INCOMPLETE"
                  ? "Some inventory valuation data is unavailable."
                  : "Based on the inventory valuation method."
          }
          tone={
            !recipe.isActive || costQuery.isError || cost?.status === "INCOMPLETE"
              ? "warning"
              : "neutral"
          }
        />
      </section>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Catalog record" title="Recipe information" />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Product SKU
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {recipe.Product.sku || "Not assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Product ID
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {recipe.productId}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Created
            </dt>
            <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
              {formatDate(recipe.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Last updated
            </dt>
            <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
              {formatDate(recipe.updatedAt)}
            </dd>
          </div>
        </dl>
      </Card>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Composition" title="Recipe items" />
        {recipe.RecipeItem.length ? (
          <div className="overflow-x-auto">
            <Table className="min-w-full text-left text-sm">
              <TableHeader className="text-xs text-[var(--muted-foreground)]">
                <TableRow>
                  <TableHead className="pb-2 pr-4 font-medium">Item</TableHead>
                  <TableHead className="pb-2 pr-4 font-medium">Type</TableHead>
                  <TableHead className="pb-2 pr-4 font-medium">Quantity</TableHead>
                  <TableHead className="pb-2 font-medium">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recipe.RecipeItem.map((item) => (
                  <TableRow key={item.id} className="border-t border-[var(--border)]">
                    <TableCell className="py-3 pr-4">
                      <span className="font-medium text-[var(--foreground)]">
                        {item.InventoryItem.name}
                      </span>
                      <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                        {item.InventoryItem.code}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-[var(--foreground)]">
                      {item.InventoryItem.type}
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-[var(--foreground)]">
                      {formatQuantity(item.quantity)}{" "}
                      {item.unit || item.InventoryItem.unit || ""}
                    </TableCell>
                    <TableCell className="py-3">
                      <StatusBadge
                        tone={
                          item.InventoryItem.isActive ? "success" : "warning"
                        }
                      >
                        {item.InventoryItem.isActive ? "Active" : "Inactive"}
                      </StatusBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState
            title="No recipe items"
            description="This recipe does not contain any ingredients or supplies yet."
          />
        )}
      </Card>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader
          eyebrow="Estimated recipe-item cost"
          title="Inventory valuation"
        />
        <p className="text-sm leading-6 text-[var(--muted-foreground)]">
          Estimate only; no accounting entry is posted. Each item uses its
          configured inventory valuation method.
        </p>
        {!recipe.isActive ? (
          <p className="mt-3 text-sm text-[var(--muted-foreground)]">
            Cost estimates are available only for active recipes.
          </p>
        ) : costQuery.isPending ? (
          <p className="mt-3 text-sm text-[var(--muted-foreground)]">
            Calculating estimate...
          </p>
        ) : costQuery.isError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Cost estimate is unavailable. No cost is substituted.
          </p>
        ) : cost ? (
          <>
            <p className="mt-3 text-lg font-semibold text-[var(--foreground)]">
              {cost.totalCost === null
                ? "Incomplete estimate"
                : formatCost(cost.totalCost, cost.currencyCode)}
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">
              {cost.status === "COMPLETE"
                ? "All recipe item costs are available."
                : "Configure missing costs or unit conversions to complete this estimate."}
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {cost.lines.map((line) => (
                <li
                  key={line.inventoryItemId}
                  className="flex flex-wrap justify-between gap-3 border-t border-[var(--border)] pt-2"
                >
                  <span className="text-[var(--foreground)]">
                    {line.ingredientName} · {formatQuantity(line.quantity)}{" "}
                    {line.recipeUnit}
                  </span>
                  <span className="text-[var(--muted-foreground)]">
                    {line.lineCost === null
                      ? line.missingReason?.replaceAll("_", " ") ??
                        "Cost unavailable"
                      : formatCost(line.lineCost, cost.currencyCode)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Card>
    </div>
  );
}
