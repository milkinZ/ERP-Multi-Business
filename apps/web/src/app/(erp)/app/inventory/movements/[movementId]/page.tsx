"use client";
import { Card } from "@/components/ui/card";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import {
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getInventoryMovement,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import { InventoryMovementReversalAction } from "@/features/erp/inventory/components/inventory-movement-reversal-action";
import { useAuthStore } from "@/stores/auth.store";

function formatAmount(value?: number | string | null) {
  if (value === undefined || value === null) return "Not recorded";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Not recorded";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 6,
  }).format(amount);
}

export default function InventoryMovementDetailPage() {
  const params = useParams<{ movementId: string }>();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const query = useQuery({
    queryKey: tenantId
      ? inventoryKeys.movement(tenantId, params.movementId)
      : ["inventory-movement", "unauthenticated", params.movementId],
    queryFn: () => getInventoryMovement(token as string, params.movementId),
    enabled: Boolean(token && tenantId && canRead && params.movementId),
    staleTime: 15_000,
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Inventory access is restricted"
        description="Your current tenant session does not include inventory.read."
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
        title="Unable to load stock operation"
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? "This stock operation was not found in the current tenant."
            : "The inventory movement API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Stock operation not found"
        description="The API returned no movement for this route."
      />
    );
  }

  const movement = query.data;
  const isReversal = movement.referenceType === "MANUAL_REVERSAL";
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / stock / operation"
        title={movement.InventoryItem?.name ?? "Stock operation"}
        description="Append-only movement record. Corrections are recorded as linked adjustment entries."
        actions={
          <>
            <StatusBadge tone={isReversal ? "info" : "neutral"}>
              {isReversal ? "Reversal entry" : movement.type}
            </StatusBadge>
            <InventoryMovementReversalAction movement={movement} />
            <Link
              href="/app/inventory/activity"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to Movement History
            </Link>
          </>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Movement quantity"
          value={`${formatAmount(movement.quantity)} ${movement.unit ?? ""}`.trim()}
          detail="Recorded transaction quantity"
          tone="info"
        />
        <MetricCard
          title="Stock after"
          value={`${formatAmount(movement.afterQuantity)} ${movement.unit ?? ""}`.trim()}
          detail={`Before: ${formatAmount(movement.beforeQuantity)}`}
          tone="neutral"
        />
        <MetricCard
          title="Recorded unit cost"
          value={formatAmount(movement.unitCost)}
          detail={`Total cost: ${formatAmount(movement.totalCost)}`}
          tone="neutral"
        />
      </section>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Ledger record" title="Operation information" />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Movement ID
            </dt>
            <dd className="mt-1 break-all text-sm font-semibold text-[var(--foreground)]">
              {movement.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Item
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {movement.InventoryItem?.name ?? movement.inventoryItemId} (
              {movement.InventoryItem?.code ?? "No code"})
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Warehouse
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {movement.Warehouse?.name ?? movement.warehouseId ?? "No warehouse"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Created
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
              {new Intl.DateTimeFormat("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(movement.createdAt))}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Recorded by
            </dt>
            <dd className="mt-1 break-all text-sm font-semibold text-[var(--foreground)]">
              {movement.User?.email ?? movement.createdById ?? "System"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Reference
            </dt>
            <dd className="mt-1 break-all text-sm font-semibold text-[var(--foreground)]">
              {movement.referenceType && movement.referenceId
                ? `${movement.referenceType} · ${movement.referenceId}`
                : "Manual operation"}
            </dd>
          </div>
        </dl>
        {movement.note ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h3 className="text-xs font-medium text-[var(--muted-foreground)]">
              Note
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
              {movement.note}
            </p>
          </div>
        ) : null}
        {isReversal && movement.referenceId ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <Link
              href={`/app/inventory/movements/${movement.referenceId}`}
              className="text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              View original stock operation
            </Link>
          </div>
        ) : null}
        {movement.reversedByMovementId ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <Link
              href={`/app/inventory/movements/${movement.reversedByMovementId}`}
              className="text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              View linked reversal
            </Link>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
