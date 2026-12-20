"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, UnavailableState } from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getWarehouse,
  warehouseKeys,
} from "@/features/erp/warehouses/api/queries";
import { WarehouseForm } from "@/features/erp/warehouses/components/warehouse-form";
import { useAuthStore } from "@/stores/auth.store";

export default function EditWarehousePage() {
  const params = useParams<{ warehouseId: string }>();
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "warehouse.read");
  const canUpdate = hasPermission(session, "warehouse.update");
  const query = useQuery({
    queryKey: tenantId
      ? warehouseKeys.detail(tenantId, params.warehouseId)
      : ["warehouses", "unauthenticated", params.warehouseId],
    queryFn: () => getWarehouse(token as string, params.warehouseId),
    enabled: Boolean(token && tenantId && canRead && params.warehouseId),
    staleTime: 60_000,
  });

  if (!canUpdate) {
    return (
      <UnavailableState
        title="Warehouse update access is restricted"
        description="Your current tenant session does not include the warehouse.update permission."
      />
    );
  }
  if (!canRead) {
    return (
      <UnavailableState
        title="Warehouse access is restricted"
        description="The warehouse.read permission is required to load warehouse details for editing."
      />
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
        <div className="h-56 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <UnavailableState
        title="Unable to load warehouse"
        description={
          query.error instanceof ApiError &&
          (query.error.status === 400 || query.error.status === 404)
            ? "This warehouse was not found in the current tenant."
            : "The warehouse detail API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Warehouse not found"
        description="The API returned no warehouse record for this route."
      />
    );
  }

  const warehouse = query.data;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / warehouse / edit"
        title={`Edit ${warehouse.name}`}
        description="Update the warehouse name and outlet assignment."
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
        <WarehouseForm
          key={warehouse.id}
          warehouse={warehouse}
          onSaved={() => router.back()}
        />
      </Card>
    </div>
  );
}
