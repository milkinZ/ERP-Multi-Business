"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
  cancelWarehouseTransfer,
  getWarehouseTransfer,
  inventoryKeys,
  shipWarehouseTransfer,
} from "@/features/erp/inventory/api/queries";
import { useAuthStore } from "@/stores/auth.store";

function formatDate(value?: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function WarehouseTransferDetailPage() {
  const params = useParams<{ transferId: string }>();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const canAdjust = hasPermission(session, "inventory.adjust");
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: tenantId
      ? inventoryKeys.transfer(tenantId, params.transferId)
      : ["inventory-transfer", "unauthenticated", params.transferId],
    queryFn: () => getWarehouseTransfer(token as string, params.transferId),
    enabled: Boolean(token && tenantId && canRead && params.transferId),
    staleTime: 15_000,
  });
  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return cancelWarehouseTransfer(token, params.transferId);
    },
    retry: 0,
    onSuccess: async () => {
      if (tenantId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.transfer(tenantId, params.transferId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.transfers(tenantId),
          }),
        ]);
      }
    },
  });
  const shipMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return shipWarehouseTransfer(token, params.transferId);
    },
    retry: 0,
    onSuccess: async () => {
      if (tenantId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.transfer(tenantId, params.transferId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.transfers(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.history(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.list(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.all(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: inventoryKeys.stockBalancesForTenant(tenantId),
          }),
        ]);
      }
    },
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
        title="Unable to load warehouse transfer"
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? "This transfer was not found in the current tenant."
            : "The tenant-scoped transfer API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Warehouse transfer not found"
        description="The API returned no transfer for this route."
      />
    );
  }

  const transfer = query.data;
  const requestedQuantity = transfer.Items.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const receivedQuantity = transfer.Items.reduce(
    (total, item) => total + item.receivedQuantity,
    0,
  );
  const mutationError = cancelMutation.error ?? shipMutation.error;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / stock / warehouse transfer"
        title={`${transfer.SourceWarehouse.name} → ${transfer.DestinationWarehouse.name}`}
        description="Transfer request, item quantities, and receipt history."
        actions={
          <>
            <StatusBadge
              tone={
                transfer.status === "RECEIVED"
                  ? "success"
                  : transfer.status === "CANCELLED"
                    ? "neutral"
                    : "info"
              }
            >
              {transfer.status}
            </StatusBadge>
            {canAdjust && transfer.status === "PENDING" ? (
              <>
                <button
                  type="button"
                  disabled={shipMutation.isPending || cancelMutation.isPending}
                  onClick={() => shipMutation.mutate()}
                  className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {shipMutation.isPending ? "Shipping..." : "Ship transfer"}
                </button>
                <button
                  type="button"
                  disabled={shipMutation.isPending || cancelMutation.isPending}
                  onClick={() => cancelMutation.mutate()}
                  className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
                >
                  {cancelMutation.isPending ? "Cancelling..." : "Cancel transfer"}
                </button>
              </>
            ) : null}
            {canAdjust &&
            (transfer.status === "IN_TRANSIT" ||
              transfer.status === "PARTIALLY_RECEIVED") ? (
              <Link
                href={`/app/inventory/transfers#transfer-${transfer.id}`}
                className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Record receipt
              </Link>
            ) : null}
            <Link
              href="/app/inventory/transfers"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to transfers
            </Link>
          </>
        }
      />
      {mutationError ? (
        <p role="alert" className="text-sm text-destructive">
          {mutationError instanceof Error
            ? mutationError.message
            : "Unable to update this transfer."}
        </p>
      ) : null}
      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Status"
          value={transfer.status.replaceAll("_", " ")}
          detail={`Created ${formatDate(transfer.createdAt)}`}
          tone="info"
        />
        <MetricCard
          title="Requested quantity"
          value={String(requestedQuantity)}
          detail={`${transfer.Items.length} inventory item${transfer.Items.length === 1 ? "" : "s"}`}
          tone="neutral"
        />
        <MetricCard
          title="Received quantity"
          value={String(receivedQuantity)}
          detail={`Shipped ${formatDate(transfer.shippedAt)}`}
          tone="neutral"
        />
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Transfer record" title="Transfer items" />
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr>
                {["Item", "Unit", "Requested", "Received", "Remaining"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em]"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {transfer.Items.map((item) => (
                <tr key={item.id} className="border-t border-border">
                  <td className="px-3 py-3">
                    {item.InventoryItem?.name ?? item.inventoryItemId}
                  </td>
                  <td className="px-3 py-3">{item.InventoryItem?.unit ?? "—"}</td>
                  <td className="px-3 py-3">{item.quantity}</td>
                  <td className="px-3 py-3">{item.receivedQuantity}</td>
                  <td className="px-3 py-3">
                    {Math.max(0, item.quantity - item.receivedQuantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {transfer.note ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h3 className="text-xs font-medium text-[var(--muted-foreground)]">
              Note
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
              {transfer.note}
            </p>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Append-only history" title="Receipts" />
        {!transfer.Receipts?.length ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            No receipt has been recorded for this transfer.
          </p>
        ) : (
          <div className="space-y-3">
            {transfer.Receipts.map((receipt) => (
              <article
                key={receipt.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-4"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Received {formatDate(receipt.createdAt)}
                  </p>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    {receipt.CreatedBy?.email ?? "Unknown user"}
                  </p>
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  {receipt.Items.map((item) => (
                    <li key={item.id}>
                      {item.InventoryItem?.name ?? item.inventoryItemId}:{" "}
                      {item.receivedQuantity} {item.InventoryItem?.unit ?? ""}
                    </li>
                  ))}
                </ul>
                {receipt.note ? (
                  <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                    {receipt.note}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
