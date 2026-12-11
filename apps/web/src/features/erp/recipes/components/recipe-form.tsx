"use client";

import React, { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import type { InventoryItem } from "@/features/erp/inventory/api/queries";
import {
  createRecipe,
  recipeKeys,
  updateRecipe,
  type Recipe,
} from "@/features/erp/recipes/api/queries";
import { RecipeItemsEditor } from "@/features/erp/recipes/components/recipe-items-editor";
import { SearchableCombobox } from "@/features/erp/recipes/components/searchable-combobox";
import {
  recipeSchema,
  type RecipeFormInput,
  type RecipeFormValues,
} from "@/features/erp/recipes/schemas/recipe.schema";
import type { Product } from "@/features/erp/products/api/queries";
import { useAuthStore } from "@/stores/auth.store";

export function RecipeForm({
  products,
  inventoryItems,
  recipe,
  onCreated,
}: {
  products: Product[];
  inventoryItems: InventoryItem[];
  recipe?: Recipe;
  onCreated: (productId: string) => void;
}) {
  const token = useAuthStore((state) => state.accessToken);
  const tenantId = useAuthStore((state) => state.session?.tenantId);
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const recipeItems = useMemo(
    () =>
      inventoryItems.filter(
        (item) => item.type === "INGREDIENT" || item.type === "SUPPLY",
      ),
    [inventoryItems],
  );
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RecipeFormInput, unknown, RecipeFormValues>({
    resolver: zodResolver(recipeSchema),
    defaultValues: recipe
      ? {
          productId: recipe.productId,
          items: recipe.RecipeItem.map(
            ({ inventoryItemId, quantity, unit }) => ({
              inventoryItemId,
              quantity,
              unit: unit ?? "",
            }),
          ),
        }
      : { productId: "", items: [{ inventoryItemId: "", quantity: 1 }] },
  });

  useEffect(() => {
    reset(
      recipe
        ? {
            productId: recipe.productId,
            items: recipe.RecipeItem.map(
              ({ inventoryItemId, quantity, unit }) => ({
                inventoryItemId,
                quantity,
                unit: unit ?? "",
              }),
            ),
          }
        : { productId: "", items: [{ inventoryItemId: "", quantity: 1 }] },
    );
  }, [recipe, reset]);

  const mutation = useMutation({
    mutationFn: (values: RecipeFormValues) => {
      if (!token) throw new Error("Authentication required");
      return recipe
        ? updateRecipe(token, recipe.productId, {
            ...values,
            expectedRevision: recipe.revision,
          })
        : createRecipe(token, values);
    },
    retry: 0,
    onSuccess: async (recipe) => {
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: recipeKeys.byProduct(tenantId, recipe.productId),
        });
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: recipeKeys.list(tenantId, { page: 1, limit: 20 }),
        });
      setServerError(null);
      onCreated(recipe.productId);
    },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 403) {
        setServerError("You do not have permission to create recipes.");
        return;
      }
      if (
        cause instanceof ApiError &&
        (cause.status === 400 || cause.status === 409)
      ) {
        setServerError(
          "The recipe could not be saved. Check the product, ingredients, and quantities, then try again.",
        );
        return;
      }
      setServerError(
        cause instanceof Error ? cause.message : "Unable to create recipe",
      );
    },
  });

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="space-y-5"
      noValidate
    >
      <div>
        <p className="text-sm font-medium text-foreground">Product</p>
        <div className="mt-2">
          <Controller
            control={control}
            name="productId"
            render={({ field }) => (
              <SearchableCombobox
                label="Product"
                placeholder="Select product"
                items={products.map((product) => ({
                  id: product.id,
                  label: product.name,
                  description: product.sku,
                }))}
                value={field.value}
                onChange={field.onChange}
                disabled={Boolean(recipe)}
                ariaInvalid={Boolean(errors.productId)}
              />
            )}
          />
        </div>
        {errors.productId ? (
          <span className="mt-1 block text-xs text-destructive">
            {errors.productId.message}
          </span>
        ) : null}
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">Recipe items</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Enter positive quantities with up to six decimal places. Recipe units
          may differ from stock units when a valid tenant or item conversion is
          configured; leave the unit blank to use the stock unit. Active
          ingredients and supplies are available as recipe items.
        </p>
        <div className="mt-3">
          <RecipeItemsEditor
            control={control}
            register={register}
            errors={errors}
            inventoryItems={recipeItems}
          />
        </div>
      </div>
      {serverError ? (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
      {recipe?.publicationStatus === "PUBLISHED" ? (
        <p className="text-sm text-[var(--warning)]">
          Saving composition changes returns this recipe to draft. New orders
          that require this recipe will be blocked until it is published again;
          existing order snapshots are unchanged.
        </p>
      ) : null}
      <Button
        type="submit"
        disabled={
          mutation.isPending ||
          !token ||
          !products.length ||
          !recipeItems.length
        }
        className="w-full"
      >
        {mutation.isPending
          ? "Saving recipe..."
          : recipe
            ? "Save recipe"
            : "Create recipe"}
      </Button>
    </form>
  );
}
