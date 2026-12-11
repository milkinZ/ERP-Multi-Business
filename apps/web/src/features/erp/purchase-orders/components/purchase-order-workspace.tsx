"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  getAllInventoryItems,
  inventoryKeys,
} from "@/features/erp/inventory/api/queries";
import {
  getSuppliers,
  supplierKeys,
} from "@/features/erp/suppliers/api/queries";
import {
  getWarehouses,
  warehouseKeys,
} from "@/features/erp/warehouses/api/queries";
import { PurchaseOrderForm } from "@/features/erp/purchase-orders/components/purchase-order-form";
import {
  cancelPurchaseOrder,
  getPurchaseOrders,
  purchaseOrderKeys,
  type PurchaseOrder,
  type PurchaseOrderStatus,
  updatePurchaseOrderStatus,
} from "@/features/erp/purchase-orders/api/queries";
import {
  cancellablePurchaseOrderStatuses,
  purchaseOrderStatusTransitions,
  purchaseOrderTransitionLabel,
} from "@/features/erp/purchase-orders/purchase-order-lifecycle";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

const statuses: PurchaseOrderStatus[] = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "RECEIVED",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
];
function statusTone(status: PurchaseOrderStatus) {
  if (status === "COMPLETED" || status === "RECEIVED")
    return "success" as const;
  if (status === "CANCELLED" || status === "REJECTED") return "danger" as const;
  if (status === "APPROVED" || status === "PARTIALLY_RECEIVED")
    return "info" as const;
  return "warning" as const;
}

function formatAmount(value: number, currencyCode?: string | null) {
  return currencyCode
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 0,
      }).format(value)
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
        value,
      );
}

export function PurchaseOrderWorkspace() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "purchase_order.read");
  const canCreate = hasPermission(session, "purchase_order.create");
  const canUpdate = hasPermission(session, "purchase_order.update");
  const canTransition =
    hasPermission(session, "purchase_order.approve") &&
    hasPermission(session, "purchase_order.receive");
  const canReceive = hasPermission(session, "purchase_order.receive");
  const canReadSuppliers = hasPermission(session, "supplier.read");
  const canReadWarehouses = hasPermission(session, "warehouse.read");
  const canReadInventory = hasPermission(session, "inventory.read");
  const [status, setStatus] = useState<PurchaseOrderStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<
    "createdAt" | "expectedDeliveryDate" | "totalAmount" | "poNumber"
  >("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const filters = {
    ...(status ? { status } : {}),
    ...(search ? { search } : {}),
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
    sortBy,
    sortOrder,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };

  const suppliersQuery = useQuery({
    queryKey: tenantId
      ? supplierKeys.options(tenantId)
      : ["suppliers", "unauthenticated"],
    queryFn: () => getSuppliers(token as string),
    enabled: Boolean(token && tenantId && canRead && canReadSuppliers),
    staleTime: 60_000,
  });
  const warehousesQuery = useQuery({
    queryKey: tenantId
      ? warehouseKeys.all(tenantId)
      : ["warehouses", "unauthenticated"],
    queryFn: () => getWarehouses(token as string),
    enabled: Boolean(token && tenantId && canRead && canReadWarehouses),
    staleTime: 60_000,
  });
  const inventoryQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.all(tenantId)
      : ["inventory", "unauthenticated"],
    queryFn: () => getAllInventoryItems(token as string),
    enabled: Boolean(token && tenantId && canRead && canReadInventory),
    staleTime: 15_000,
  });
  const ordersQuery = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.list(tenantId, filters)
      : ["purchase-orders", "unauthenticated"],
    queryFn: () => getPurchaseOrders(token as string, filters),
    enabled: Boolean(token && tenantId && canRead && !invalidDateRange),
    staleTime: 30_000,
  });
  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      poNumber: string;
      status: PurchaseOrderStatus;
    }) => {
      if (!token) throw new Error("Authentication required");
      return updatePurchaseOrderStatus(token, id, status);
    },
    retry: 0,
    onSuccess: async (_, { poNumber, status }) => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: purchaseOrderKeys.all(tenantId),
        });
      }
      setActionError(null);
      setActionMessage(`${poNumber} moved to ${status}.`);
    },
    onError: (cause) => {
      setActionMessage(null);
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to update Purchase Order lifecycle",
      );
    },
  });
  const cancelMutation = useMutation({
    mutationFn: ({ id }: { id: string; poNumber: string }) => {
      if (!token) throw new Error("Authentication required");
      return cancelPurchaseOrder(token, id);
    },
    retry: 0,
    onSuccess: async (_, { poNumber }) => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: purchaseOrderKeys.all(tenantId),
        });
      }
      setActionError(null);
      setActionMessage(`${poNumber} cancelled.`);
    },
    onError: (cause) => {
      setActionMessage(null);
      setActionError(
        cause instanceof Error ? cause.message : "Unable to cancel Purchase Order",
      );
    },
  });

  if (!canRead)
    return (
      <UnavailableState
        title="Purchase Order access is restricted"
        description="Your current tenant session does not include the purchase_order.read permission."
      />
    );
  if (!canReadSuppliers || !canReadWarehouses || !canReadInventory)
    return (
      <UnavailableState
        title="Purchase Order dependencies are restricted"
        description="Creating and interpreting Purchase Orders requires Supplier, Warehouse, and Inventory read permissions."
      />
    );
  if (
    suppliersQuery.isPending ||
    warehousesQuery.isPending ||
    inventoryQuery.isPending ||
    ordersQuery.isPending
  )
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  if (
    suppliersQuery.isError ||
    warehousesQuery.isError ||
    inventoryQuery.isError ||
    ordersQuery.isError
  )
    return (
      <UnavailableState
        title="Unable to load Purchase Orders"
        description={
          [
            suppliersQuery.error,
            warehousesQuery.error,
            inventoryQuery.error,
            ordersQuery.error,
          ].some((error) => error instanceof ApiError && error.status === 403)
            ? "Your session is not authorized to read a required Purchase Order dependency."
            : "A required Purchase Order API could not be reached. No placeholder data is shown."
        }
      />
    );

  const suppliers = suppliersQuery.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const inventoryItems = inventoryQuery.data ?? [];
  const orders = ordersQuery.data?.data ?? [];
  const pagination = ordersQuery.data?.pagination;
  const renderOrderActions = (order: PurchaseOrder) => {
    const canChangeStatus =
      canTransition && purchaseOrderStatusTransitions[order.status].length > 0;
    const canReceiveOrder =
      canReceive &&
      Boolean(order.warehouseId) &&
      (order.status === "APPROVED" ||
        order.status === "PARTIALLY_RECEIVED");
    const canCancelOrder =
      canUpdate && cancellablePurchaseOrderStatuses.includes(order.status);

    return (
      <div className="flex flex-wrap items-center gap-3">
        {canChangeStatus
          ? purchaseOrderStatusTransitions[order.status].map((nextStatus) => (
              <button
                key={nextStatus}
                type="button"
                disabled={
                  statusMutation.isPending || cancelMutation.isPending
                }
                onClick={() => {
                  setActionError(null);
                  setActionMessage(null);
                  statusMutation.mutate({
                    id: order.id,
                    poNumber: order.poNumber,
                    status: nextStatus,
                  });
                }}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {statusMutation.isPending &&
                statusMutation.variables?.id === order.id &&
                statusMutation.variables.status === nextStatus
                  ? "Updating..."
                  : purchaseOrderTransitionLabel(nextStatus)}
              </button>
            ))
          : null}
        {canReceiveOrder ? (
          <button
            type="button"
            onClick={() =>
              router.push(
                `/app/purchase-orders/${order.id}#receive-purchase-order`,
              )
            }
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            Receive
          </button>
        ) : null}
        {canCancelOrder ? (
          <button
            type="button"
            disabled={statusMutation.isPending || cancelMutation.isPending}
            onClick={() => {
              if (
                !window.confirm(`Cancel Purchase Order ${order.poNumber}?`)
              ) {
                return;
              }
              setActionError(null);
              setActionMessage(null);
              cancelMutation.mutate({
                id: order.id,
                poNumber: order.poNumber,
              });
            }}
            className="cursor-pointer text-xs font-semibold text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelMutation.isPending &&
            cancelMutation.variables?.id === order.id
              ? "Cancelling..."
              : "Cancel"}
          </button>
        ) : null}
        {!canChangeStatus && !canReceiveOrder && !canCancelOrder ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Purchase Order transactions
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Backend-authoritative supplier orders and lifecycle state.
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => setIsCreateOpen((open) => !open)}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
          >
            {isCreateOpen ? "Close form" : "New Purchase Order"}
          </button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </div>
      {isCreateOpen && canCreate ? (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <SectionHeader
            eyebrow="Transaction action"
            title="Create Purchase Order"
          />
          <PurchaseOrderForm
            suppliers={suppliers}
            warehouses={warehouses}
            inventoryItems={inventoryItems}
            onSaved={(id) => {
              setIsCreateOpen(false);
              router.push(`/app/purchase-orders/${id}`);
            }}
          />
        </section>
      ) : null}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Purchase Order register
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Search, review, and manage supplier orders in this tenant.
            </p>
          </div>
          <form
            className="flex w-full gap-2 sm:w-auto"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setSearch(searchDraft.trim());
            }}
          >
            <label className="sr-only" htmlFor="purchase-order-search">
              Search Purchase Orders
            </label>
            <input
              id="purchase-order-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              maxLength={100}
              placeholder="PO number or supplier"
              className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64 sm:flex-none"
            />
            <button
              type="submit"
              className="h-10 shrink-0 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </button>
          </form>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Status
            <select
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as PurchaseOrderStatus | "");
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="">All statuses</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Created from
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) => {
                setPage(1);
                setFromDate(event.target.value);
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            />
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Created to
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => {
                setPage(1);
                setToDate(event.target.value);
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            />
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Sort by
            <select
              value={sortBy}
              onChange={(event) => {
                setPage(1);
                setSortBy(
                  (
                    [
                      "createdAt",
                      "expectedDeliveryDate",
                      "totalAmount",
                      "poNumber",
                    ] as const
                  ).find((value) => value === event.target.value) ?? "createdAt",
                );
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="createdAt">Created date</option>
              <option value="expectedDeliveryDate">Expected delivery</option>
              <option value="totalAmount">Total amount</option>
              <option value="poNumber">PO number</option>
            </select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Order
            <select
              value={sortOrder}
              onChange={(event) => {
                setPage(1);
                setSortOrder(event.target.value === "asc" ? "asc" : "desc");
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Rows per page
            <select
              aria-label="Purchase Order rows per page"
              value={pageSize}
              onChange={(event) => {
                setPage(1);
                setPageSize(Number(event.target.value));
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              {[10, 20, 50].map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </select>
          </label>
        </div>
        {invalidDateRange ? (
          <p role="alert" className="mb-4 text-sm text-destructive">
            The start date must not be later than the end date.
          </p>
        ) : null}
        {actionMessage ? (
          <p role="status" className="mb-3 text-sm text-[var(--muted-foreground)]">
            {actionMessage}
          </p>
        ) : null}
        {actionError ? (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {actionError}
          </p>
        ) : null}
        {!orders.length ? (
          <EmptyState
            title="No Purchase Orders"
            description="The backend returned no Purchase Orders for this tenant and filter."
          />
        ) : (
          <>
            <div className="mt-4 hidden overflow-hidden rounded-xl border border-border bg-card md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      {[
                        "PO number",
                        "Supplier",
                        "Warehouse",
                        "Total",
                        "Status",
                        "Created",
                        "Actions",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr
                        key={order.id}
                        className="border-t border-border transition-colors hover:bg-muted/50"
                      >
                        <td className="px-4 py-4">
                          <Link
                            href={`/app/purchase-orders/${order.id}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {order.poNumber}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {order.id}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {order.Supplier?.name ?? order.supplierId}
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {order.Warehouse?.name ?? order.warehouseId ?? "-"}
                        </td>
                        <td className="px-4 py-4 font-medium text-foreground">
                          {formatAmount(order.totalAmount, order.currencyCode)}
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge tone={statusTone(order.status)}>
                            {order.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-4">
                          {renderOrderActions(order)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <section className="mt-4 space-y-3 md:hidden">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/app/purchase-orders/${order.id}`}
                        className="break-words font-semibold text-[var(--foreground)] hover:underline"
                      >
                        {order.poNumber}
                      </Link>
                      <p className="mt-1 truncate text-xs text-[var(--muted-foreground)]">
                        {order.Supplier?.name ?? order.supplierId}
                      </p>
                    </div>
                    <StatusBadge tone={statusTone(order.status)}>
                      {order.status}
                    </StatusBadge>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[var(--muted-foreground)]">
                        Warehouse
                      </dt>
                      <dd className="mt-1 truncate font-medium text-[var(--foreground)]">
                        {order.Warehouse?.name ?? order.warehouseId ?? "-"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[var(--muted-foreground)]">Total</dt>
                      <dd className="mt-1 break-words font-medium text-[var(--foreground)]">
                        {formatAmount(order.totalAmount, order.currencyCode)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--muted-foreground)]">
                        Created
                      </dt>
                      <dd className="mt-1 font-medium text-[var(--foreground)]">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 border-t border-border pt-3">
                    {renderOrderActions(order)}
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
        {pagination ? (
          <div className="mt-4 flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
            <span>
              {pagination.total} Purchase Order
              {pagination.total === 1 ? "" : "s"} · Page {page} of{" "}
              {Math.max(pagination.pages, 1)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || ordersQuery.isFetching}
                onClick={() => setPage((value) => value - 1)}
                className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.pages || ordersQuery.isFetching}
                onClick={() => setPage((value) => value + 1)}
                className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
