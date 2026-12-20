"use client";
import { Button } from "@/components/ui/button";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, UnavailableState } from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getInventoryItem,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import { InventoryItemForm } from "@/features/erp/inventory/components/inventory-item-form";
import { useAuthStore } from "@/stores/auth.store";

export default function EditInventoryItemPage() {
  const params = useParams<{ inventoryItemId: string }>();
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const canAdjust = hasPermission(session, "inventory.adjust");
  const query = useQuery({
    queryKey: tenantId
      ? inventoryKeys.item(tenantId, params.inventoryItemId)
      : ["inventory-item", "unauthenticated", params.inventoryItemId],
    queryFn: () => getInventoryItem(token as string, params.inventoryItemId),
    enabled: Boolean(token && tenantId && canRead && params.inventoryItemId),
    staleTime: 15_000,
  });

  if (!canAdjust) {
    return (
      <UnavailableState
        title="Inventory update access is restricted"
        description="Your current tenant session does not include the inventory.adjust permission."
      />
    );
  }
  if (!canRead) {
    return (
      <UnavailableState
        title="Inventory access is restricted"
        description="The inventory.read permission is required to load item details for editing."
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
        title="Unable to load inventory item"
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? "This inventory item was not found in the current tenant."
            : "The inventory detail API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Inventory item not found"
        description="The API returned no inventory item for this route."
      />
    );
  }
  if (!query.data.isActive) {
    return (
      <UnavailableState
        title="Archived items cannot be edited"
        description="Archived inventory items retain their history. Create a new item if an active catalog record is needed."
      />
    );
  }

  const item = query.data;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / inventory / edit"
        title={`Edit ${item.name}`}
        description="Update the inventory catalog record without changing its stock or movement history."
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
      <InventoryItemForm
        key={item.id}
        item={item}
        onSaved={() => router.back()}
      />
    </div>
  );
}
