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
import { ConfirmDialog } from "@/components/ui/alert-dialog";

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
import { ActivityTimeline } from "@/components/data-display/patterns";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  cancelWarehouseTransfer,
  getWarehouseTransfer,
  inventoryKeys,
  shipWarehouseTransfer,
} from "@/features/erp/inventory/api/queries";
import { useAuthStore } from "@/stores/auth.store";
import { usePreferences } from "@/providers/preferences-provider";
import { getIntlLocale } from "@/lib/i18n";

function formatDate(value: string | null | undefined, locale: string, fallback: string) {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function WarehouseTransferDetailPage() {
  const { locale, t } = usePreferences();
  const intlLocale = getIntlLocale(locale);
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
        title={t("Inventory access is restricted")}
        description={t("Your current tenant session does not include inventory.read.")}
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
        title={t("Unable to load warehouse transfer")}
        description={
          query.error instanceof ApiError && query.error.status === 404
            ? t("This transfer was not found in the current tenant.")
            : t("The tenant-scoped transfer API could not be reached.")
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title={t("Warehouse transfer not found")}
        description={t("The API returned no transfer for this route.")}
      />
    );
  }

  const transfer = query.data;
  const activityItems = [
    {
      id: `${transfer.id}-created`,
      title: t("Transfer created"),
      time: transfer.createdAt,
      status: "complete" as const,
      description: `${transfer.SourceWarehouse.name} → ${transfer.DestinationWarehouse.name}`,
    },
    ...(transfer.shippedAt
      ? [
          {
            id: `${transfer.id}-shipped`,
            title: t("Transfer shipped"),
            time: transfer.shippedAt,
            status: "complete" as const,
          },
        ]
      : []),
    ...[...(transfer.Receipts ?? [])]
      .sort(
        (left, right) =>
          new Date(left.createdAt).getTime() -
          new Date(right.createdAt).getTime(),
      )
      .map((receipt) => ({
      id: receipt.id,
      title: receipt.CreatedBy?.email
        ? t("Receipt recorded by {email}", { email: receipt.CreatedBy.email })
        : t("Receipt recorded"),
      time: receipt.createdAt,
      status: "complete" as const,
      description: (
        <div className="space-y-2">
          <ul className="space-y-1">
            {receipt.Items.map((item) => (
              <li key={item.id}>
                {item.InventoryItem?.name ?? item.inventoryItemId}:{" "}
                {item.receivedQuantity} {item.InventoryItem?.unit ?? ""}
              </li>
            ))}
          </ul>
          {receipt.note ? <p>{receipt.note}</p> : null}
        </div>
      ),
      })),
  ].sort(
    (left, right) =>
      new Date(left.time).getTime() - new Date(right.time).getTime(),
  );
  const requestedQuantity = transfer.Items.reduce(
    (total, item) => total + item.quantity,
    0,
  );
  const receivedQuantity = transfer.Items.reduce(
    (total, item) => total + item.receivedQuantity,
    0,
  );
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Tenant application / stock / warehouse transfer")}
        title={`${transfer.SourceWarehouse.name} → ${transfer.DestinationWarehouse.name}`}
        description={t("Transfer request, item quantities, and receipt history.")}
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
              {t(transfer.status)}
            </StatusBadge>
            {canAdjust && transfer.status === "PENDING" ? (
              <>
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      disabled={shipMutation.isPending || cancelMutation.isPending}
                      className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {t("Ship transfer")}
                    </Button>
                  }
                  title={t("Ship this transfer?")}
                  description={t(
                    "Shipping deducts the requested quantities from the source warehouse and moves the transfer into transit.",
                  )}
                  confirmLabel={t("Ship transfer")}
                  cancelLabel={t("Keep transfer pending")}
                  pendingLabel={t("Shipping…")}
                  confirmVariant="default"
                  disabled={cancelMutation.isPending}
                  onConfirm={async () => {
                    await shipMutation.mutateAsync();
                  }}
                />
                <ConfirmDialog
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      disabled={shipMutation.isPending || cancelMutation.isPending}
                      className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
                    >
                      {t("Cancel transfer")}
                    </Button>
                  }
                  title={t("Cancel this transfer?")}
                  description={t(
                    "This marks the pending transfer as cancelled. Only pending transfers can be cancelled.",
                  )}
                  confirmLabel={t("Cancel transfer")}
                  cancelLabel={t("Keep transfer")}
                  pendingLabel={t("Cancelling…")}
                  disabled={shipMutation.isPending}
                  onConfirm={async () => {
                    await cancelMutation.mutateAsync();
                  }}
                />
              </>
            ) : null}
            {canAdjust &&
            (transfer.status === "IN_TRANSIT" ||
              transfer.status === "PARTIALLY_RECEIVED") ? (
              <Link
                href={`/app/inventory/transfers#transfer-${transfer.id}`}
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                {t("Record receipt")}
              </Link>
            ) : null}
            <Link
              href="/app/inventory/transfers"
              className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              {t("Back to transfers")}
            </Link>
          </>
        }
      />
      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title={t("Status")}
          value={t(transfer.status)}
          detail={t("Created {date}", {
            date: formatDate(transfer.createdAt, intlLocale, t("Not recorded")),
          })}
          tone="info"
        />
        <MetricCard
          title={t("Requested quantity")}
          value={String(requestedQuantity)}
          detail={t("{count} inventory items", {
            count: transfer.Items.length,
          })}
          tone="neutral"
        />
        <MetricCard
          title={t("Received quantity")}
          value={String(receivedQuantity)}
          detail={t("Shipped {date}", {
            date: formatDate(transfer.shippedAt, intlLocale, t("Not recorded")),
          })}
          tone="neutral"
        />
      </section>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader
          eyebrow={t("Transfer record")}
          title={t("Transfer items")}
        />
        <div className="overflow-x-auto">
          <Table className="min-w-full text-left text-sm">
            <TableHeader className="bg-muted text-muted-foreground">
              <TableRow>
                {["Item", "Unit", "Requested", "Received", "Remaining"].map(
                  (heading) => (
                    <TableHead
                      key={heading}
                      className="px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em]"
                    >
                      {t(heading)}
                    </TableHead>
                  ),
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfer.Items.map((item) => (
                <TableRow key={item.id} className="border-t border-border">
                  <TableCell className="px-3 py-3">
                    {item.InventoryItem?.name ?? item.inventoryItemId}
                  </TableCell>
                  <TableCell className="px-3 py-3">{item.InventoryItem?.unit ?? "—"}</TableCell>
                  <TableCell className="px-3 py-3">{item.quantity}</TableCell>
                  <TableCell className="px-3 py-3">{item.receivedQuantity}</TableCell>
                  <TableCell className="px-3 py-3">
                    {Math.max(0, item.quantity - item.receivedQuantity)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {transfer.note ? (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <h3 className="text-xs font-medium text-[var(--muted-foreground)]">
              {t("Note")}
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
              {transfer.note}
            </p>
          </div>
        ) : null}
      </Card>

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader
          eyebrow={t("Append-only history")}
          title={t("Transfer activity")}
        />
        <ActivityTimeline
          label={t("Transfer activity")}
          locale={intlLocale}
          items={activityItems}
          className="mt-5"
        />
      </Card>
    </div>
  );
}
