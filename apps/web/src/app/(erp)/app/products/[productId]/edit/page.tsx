"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, UnavailableState } from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { getProduct, productKeys } from "@/features/erp/products/api/queries";
import { ProductForm } from "@/features/erp/products/components/product-form";
import { useAuthStore } from "@/stores/auth.store";

export default function EditProductPage() {
  const params = useParams<{ productId: string }>();
  const router = useRouter();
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

  if (!canUpdate) {
    return (
      <UnavailableState
        title="Product update access is restricted"
        description="Your current tenant session does not include the product.update permission."
      />
    );
  }
  if (!canRead) {
    return (
      <UnavailableState
        title="Product access is restricted"
        description="The product.read permission is required to load product details for editing."
      />
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
        <div className="h-56 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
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
  if (outletId && query.data.outletId !== outletId) {
    return (
      <UnavailableState
        title="Shared product is read-only in this outlet"
        description="Switch to a tenant-wide session to edit a product shared across outlets."
      />
    );
  }

  const product = query.data;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / product catalog / edit"
        title={`Edit ${product.name}`}
        description="Update catalog and Kitchen details. Stock policy remains unchanged to protect inventory and recipe links."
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
        <ProductForm
          key={product.id}
          product={product}
          defaultStockMode={product.stockMode}
          businessType=""
          onCreated={() => router.back()}
        />
      </Card>
    </div>
  );
}
