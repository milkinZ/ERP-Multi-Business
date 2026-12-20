"use client";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import React, { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";
import { Button } from "@/components/ui/button";
import {
  getKitchenStations,
  kitchenKeys,
} from "@/features/erp/kitchen/api/queries";
import { getOutlets, outletKeys } from "@/features/erp/outlets/api/queries";
import {
  createProduct,
  productKeys,
  updateProduct,
  type Product,
} from "@/features/erp/products/api/queries";
import type { ProductStockMode } from "@/features/erp/products/api/queries";
import {
  productSchema,
  type ProductFormInput,
  type ProductFormValues,
} from "@/features/erp/products/schemas/product.schema";

export function ProductForm({
  onCreated,
  defaultStockMode,
  businessType,
  product,
}: {
  onCreated: () => void;
  defaultStockMode: ProductStockMode;
  businessType: string;
  product?: Product;
}) {
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const outletId = session?.outletId;
  const canReadKitchen = hasPermission(session, "kitchen.read");
  const canReadOutlets = hasPermission(session, "outlet.read");
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const kitchenCategoriesQuery = useQuery({
    queryKey: tenantId
      ? kitchenKeys.stations(tenantId, outletId ?? undefined)
      : ["kitchen-stations", "unauthenticated"],
    queryFn: () => getKitchenStations(token as string, outletId ?? undefined),
    enabled: Boolean(token && tenantId && canReadKitchen),
    staleTime: 60_000,
  });
  const outletsQuery = useQuery({
    queryKey: tenantId
      ? outletKeys.list(tenantId, { page: 1, limit: 100, status: "ACTIVE" })
      : ["outlets", "unauthenticated"],
    queryFn: () =>
      getOutlets(token as string, { page: 1, limit: 100, status: "ACTIVE" }),
    enabled: Boolean(token && tenantId && canReadOutlets),
    staleTime: 60_000,
  });
  const kitchenCategories = useMemo(() => {
    const categories = new Map<string, string>();
    for (const station of kitchenCategoriesQuery.data ?? []) {
      if (!station.isActive) continue;
      for (const { category } of station.Categories) {
        const value = category.trim();
        const key = value.toLocaleLowerCase("en-US");
        if (value && value.length <= 64 && !categories.has(key)) {
          categories.set(key, value);
        }
      }
    }
    return [...categories.values()].sort((first, second) =>
      first.localeCompare(second),
    );
  }, [kitchenCategoriesQuery.data]);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? "",
      description: product?.description ?? "",
      sku: product?.sku ?? "",
      outletId: product?.outletId ?? outletId ?? "",
      price: product?.price ?? 0,
      stockMode: product?.stockMode ?? defaultStockMode,
      inventoryUnit: defaultStockMode === "INVENTORY_ITEM" ? "PCS" : "",
      kitchenCategory: product?.kitchenCategory ?? "",
      kitchenPrepTimeMinutes: product?.kitchenPrepTimeMinutes ?? undefined,
    },
  });
  const stockMode = watch("stockMode");
  const supportsRecipes = businessType === "CAFE";

  const mutation = useMutation({
    mutationFn: (values: ProductFormValues) => {
      if (!token) throw new Error("Authentication required");
      if (product) {
        return updateProduct(token, product.id, {
          name: values.name,
          description: values.description || null,
          sku: values.sku || null,
          ...(canReadOutlets ? { outletId: values.outletId || null } : {}),
          ...(canReadKitchen &&
          kitchenCategoriesQuery.isSuccess &&
          !kitchenCategoriesQuery.isError
            ? { kitchenCategory: values.kitchenCategory || null }
            : {}),
          kitchenPrepTimeMinutes: values.kitchenPrepTimeMinutes ?? null,
          price: values.price,
        });
      }
      return createProduct(token, {
        name: values.name,
        description: values.description || undefined,
        sku: values.sku || undefined,
        ...(canReadOutlets ? { outletId: values.outletId || null } : {}),
        stockMode: values.stockMode,
        inventoryUnit:
          values.stockMode === "INVENTORY_ITEM"
            ? values.inventoryUnit
            : undefined,
        kitchenCategory: values.kitchenCategory || undefined,
        kitchenPrepTimeMinutes: values.kitchenPrepTimeMinutes,
        price: values.price,
      });
    },
    onSuccess: async (product) => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: productKeys.all(tenantId),
        });
        await queryClient.invalidateQueries({
          queryKey: productKeys.detail(tenantId, product.id, outletId),
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      await queryClient.invalidateQueries({ queryKey: ["erp-dashboard"] });
      reset();
      setServerError(null);
      onCreated();
    },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 403) {
        setServerError(
          product
            ? "You do not have permission to update products."
            : "You do not have permission to create products.",
        );
        return;
      }
      setServerError(
        cause instanceof Error
          ? cause.message
          : product
            ? "Unable to update product"
            : "Unable to create product",
      );
    },
  });

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="space-y-4"
      noValidate
    >
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Name
        <Input
          {...register("name")}
          aria-invalid={Boolean(errors.name)}
          className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        />
        {errors.name && (
          <span className="mt-1 block text-xs text-[var(--danger)]">
            {errors.name.message}
          </span>
        )}
      </label>
      <label className="block text-sm font-medium text-[var(--foreground)]">
        SKU{" "}
        <span className="font-normal text-[var(--muted-foreground)]">
          (optional)
        </span>
        <Input
          {...register("sku")}
          aria-invalid={Boolean(errors.sku)}
          className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        />
        {errors.sku && (
          <span className="mt-1 block text-xs text-[var(--danger)]">
            {errors.sku.message}
          </span>
        )}
      </label>
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Outlet scope
        {canReadOutlets ? (
          <>
            <Select
              {...register("outletId")}
              disabled={
                Boolean(outletId) ||
                outletsQuery.isPending ||
                outletsQuery.isError
              }
              aria-invalid={Boolean(errors.outletId)}
              className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)] disabled:opacity-60"
            >
              <option value="">All outlets (tenant-wide)</option>
              {product?.outletId &&
              !outletsQuery.data?.data.some(
                (outlet) => outlet.id === product.outletId,
              ) ? (
                <option value={product.outletId}>
                  Current outlet ({product.outletId})
                </option>
              ) : null}
              {outletsQuery.data?.data.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
            {outletsQuery.isError ? (
              <span
                role="alert"
                className="mt-1 block text-xs text-[var(--danger)]"
              >
                Outlet options could not be loaded; retry before changing the
                product scope.
              </span>
            ) : null}
            {outletsQuery.isPending ? (
              <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
                Loading active outlets...
              </span>
            ) : null}
          </>
        ) : (
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            {outletId
              ? `Current session outlet (${outletId})`
              : product?.outletId
                ? `Current outlet (${product.outletId}); outlet.read is required to change this scope.`
                : "All outlets (tenant-wide). You need outlet.read to assign a specific outlet."}
          </p>
        )}
        {outletId ? (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            This session is restricted to its current outlet.
          </span>
        ) : (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            Only active outlets belonging to this tenant are selectable.
          </span>
        )}
      </label>
      {product ? (
        <p className="text-sm text-[var(--muted-foreground)]">
          Stock policy:{" "}
          {stockMode === "RECIPE"
            ? "Recipe"
            : stockMode === "INVENTORY_ITEM"
              ? "Finished goods"
              : "Untracked"}
          . Stock policy cannot be changed after creation to preserve its inventory or recipe links.
        </p>
      ) : (
        <>
          <label className="block text-sm font-medium text-[var(--foreground)]">
            Stock policy
            <Select
              {...register("stockMode")}
              className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
            >
              <option value="INVENTORY_ITEM">
                Track finished product inventory
              </option>
              {supportsRecipes ? (
                <option value="RECIPE">
                  Consume ingredients from a recipe
                </option>
              ) : null}
              <option value="UNTRACKED">Do not track stock</option>
            </Select>
            <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
              {stockMode === "RECIPE"
                ? "An active recipe with valid ingredients is required before this menu item can be sold."
                : stockMode === "INVENTORY_ITEM"
                  ? "Stock changes only through inventory movements; creating this product does not create starting stock."
                  : "No inventory movement is created for this product."}
            </span>
          </label>
          {stockMode === "INVENTORY_ITEM" ? (
            <label className="block text-sm font-medium text-[var(--foreground)]">
              Inventory unit
              <Input
                {...register("inventoryUnit")}
                maxLength={32}
                placeholder="PCS"
                aria-invalid={Boolean(errors.inventoryUnit)}
                className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
              />
              {errors.inventoryUnit && (
                <span className="mt-1 block text-xs text-[var(--danger)]">
                  {errors.inventoryUnit.message}
                </span>
              )}
            </label>
          ) : null}
        </>
      )}
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Price
        <Input
          {...register("price", { valueAsNumber: true })}
          type="number"
          min="0"
          step="1"
          aria-invalid={Boolean(errors.price)}
          className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        />
        <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
          Submitted as the backend integer price value.
        </span>
        {errors.price && (
          <span className="mt-1 block text-xs text-[var(--danger)]">
            {errors.price.message}
          </span>
        )}
      </label>
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Kitchen category{" "}
        <span className="font-normal text-[var(--muted-foreground)]">
          (optional)
        </span>
        <Select
          {...register("kitchenCategory")}
          aria-invalid={Boolean(errors.kitchenCategory)}
          disabled={
            !canReadKitchen ||
            kitchenCategoriesQuery.isPending ||
            kitchenCategoriesQuery.isError ||
            (!kitchenCategories.length && !product?.kitchenCategory)
          }
          className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        >
          <option value="">No kitchen category</option>
          {product?.kitchenCategory &&
          !kitchenCategories.some(
            (category) =>
              category.toLocaleLowerCase("en-US") ===
              product.kitchenCategory?.toLocaleLowerCase("en-US"),
          ) ? (
            <option value={product.kitchenCategory.toLocaleLowerCase("en-US")}>
              {product.kitchenCategory} (current)
            </option>
          ) : null}
          {kitchenCategories.map((category) => (
            <option key={category} value={category.toLocaleLowerCase("en-US")}>
              {category}
            </option>
          ))}
        </Select>
        {kitchenCategoriesQuery.isPending && canReadKitchen ? (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            Loading Kitchen categories...
          </span>
        ) : null}
        {!canReadKitchen ? (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            Kitchen categories require the kitchen.read permission.
          </span>
        ) : null}
        {kitchenCategoriesQuery.isError ? (
          <span
            role="alert"
            className="mt-1 block text-xs text-[var(--danger)]"
          >
            {kitchenCategoriesQuery.error instanceof ApiError &&
            kitchenCategoriesQuery.error.status === 403
              ? "You do not have permission to load Kitchen categories."
              : "Kitchen categories could not be loaded."}
          </span>
        ) : null}
        {kitchenCategoriesQuery.isSuccess && !kitchenCategories.length ? (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            No categories are configured for active Kitchen stations.
          </span>
        ) : null}
        {canReadKitchen &&
        kitchenCategories.length > 0 &&
        !kitchenCategoriesQuery.isPending &&
        !kitchenCategoriesQuery.isError ? (
          <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
            Matches a category routed to an active Kitchen station.
          </span>
        ) : null}
        {errors.kitchenCategory && (
          <span className="mt-1 block text-xs text-[var(--danger)]">
            {errors.kitchenCategory.message}
          </span>
        )}
      </label>
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Preparation target (minutes){" "}
        <span className="font-normal text-[var(--muted-foreground)]">
          (optional)
        </span>
        <Input
          {...register("kitchenPrepTimeMinutes", {
            setValueAs: (value) => (value === "" ? undefined : Number(value)),
          })}
          type="number"
          min="1"
          max="1440"
          step="1"
          className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        />
        <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
          Used for the per-item timer and station SLA.
        </span>
        {errors.kitchenPrepTimeMinutes && (
          <span className="mt-1 block text-xs text-[var(--danger)]">
            {errors.kitchenPrepTimeMinutes.message}
          </span>
        )}
      </label>
      <label className="block text-sm font-medium text-[var(--foreground)]">
        Description{" "}
        <span className="font-normal text-[var(--muted-foreground)]">
          (optional)
        </span>
        <Textarea
          {...register("description")}
          rows={3}
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--ring)]"
        />
      </label>
      {serverError && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {serverError}
        </p>
      )}
      <Button
        type="submit"
        disabled={
          mutation.isPending ||
          !token ||
          (canReadOutlets && (outletsQuery.isPending || outletsQuery.isError))
        }
        className="w-full"
      >
        {mutation.isPending
          ? product
            ? "Saving product..."
            : "Creating product..."
          : product
            ? "Save changes"
            : "Create product"}
      </Button>
    </form>
  );
}
