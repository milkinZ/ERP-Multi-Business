"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, UnavailableState } from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  getAllInventoryItems,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import { getProducts, productKeys } from "@/features/erp/products/api/queries";
import { RecipeForm } from "@/features/erp/recipes/components/recipe-form";
import {
  getRecipeByProduct,
  recipeKeys,
} from "@/features/erp/recipes/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

export default function EditRecipePage() {
  const params = useParams<{ productId: string }>();
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const outletId = session?.outletId;
  const canRead = hasPermission(session, "recipe.read");
  const canUpdate = hasPermission(session, "recipe.update");
  const canReadProducts = hasPermission(session, "product.read");
  const canReadInventory = hasPermission(session, "inventory.read");

  const recipeQuery = useQuery({
    queryKey: tenantId
      ? recipeKeys.byProduct(tenantId, params.productId)
      : ["recipes", "unauthenticated", params.productId],
    queryFn: () => getRecipeByProduct(token as string, params.productId),
    enabled: Boolean(token && tenantId && canRead && params.productId),
    staleTime: 30_000,
  });
  const productsQuery = useQuery({
    queryKey: tenantId
      ? productKeys.scoped(tenantId, outletId)
      : ["products", "unauthenticated"],
    queryFn: () => getProducts(token as string),
    enabled: Boolean(token && tenantId && canReadProducts),
    staleTime: 60_000,
  });
  const inventoryQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.all(tenantId)
      : ["inventory", "unauthenticated", "recipe-items"],
    queryFn: () => getAllInventoryItems(token as string, { status: "ACTIVE" }),
    enabled: Boolean(token && tenantId && canReadInventory),
    staleTime: 60_000,
  });

  if (!canUpdate) {
    return (
      <UnavailableState
        title="Recipe update access is restricted"
        description="Your current tenant session does not include the recipe.update permission."
      />
    );
  }
  if (!canRead || !canReadProducts || !canReadInventory) {
    return (
      <UnavailableState
        title="Recipe dependencies are restricted"
        description="Editing a recipe requires recipe.read, product.read, and inventory.read permissions."
      />
    );
  }
  if (recipeQuery.isPending || productsQuery.isPending || inventoryQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
        <div className="h-56 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
      </div>
    );
  }
  if (recipeQuery.isError || productsQuery.isError || inventoryQuery.isError) {
    const errors = [
      recipeQuery.error,
      productsQuery.error,
      inventoryQuery.error,
    ];
    const notFound = errors.some(
      (error) => error instanceof ApiError && error.status === 404,
    );
    return (
      <UnavailableState
        title={notFound ? "Recipe not found" : "Unable to load recipe"}
        description={
          notFound
            ? "This recipe was not found in the current tenant."
            : "The recipe, products, or inventory API could not be reached."
        }
      />
    );
  }
  if (!recipeQuery.data) {
    return (
      <UnavailableState
        title="Recipe not found"
        description="The API returned no recipe for this product."
      />
    );
  }
  if (!recipeQuery.data.isActive) {
    return (
      <UnavailableState
        title="Archived recipe"
        description="Restore this recipe from the recipe list before editing it."
      />
    );
  }

  const recipe = recipeQuery.data;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / composition / edit"
        title={`Edit ${recipe.Product.name}`}
        description="Update the recipe items for this product. Saving creates a new draft revision."
        actions={
          <Button
            type="button"
            onClick={() => router.back()}
            className="rounded-xl hover:cursor-pointer border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
          >
            Cancel
          </Button>
        }
      />
      <Card className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <RecipeForm
          key={recipe.id}
          products={productsQuery.data ?? []}
          inventoryItems={inventoryQuery.data ?? []}
          recipe={recipe}
          onCreated={(productId) => router.push(`/app/recipes/${productId}`)}
        />
      </Card>
    </div>
  );
}
