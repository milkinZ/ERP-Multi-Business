"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TableActionButton } from "@/components/data-display/table-actions";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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
import { getIntlLocale } from "@/lib/i18n";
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
import { usePreferences } from "@/providers/preferences-provider";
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

function formatAmount(
  value: number,
  currencyCode: string | null | undefined,
  locale: string,
) {
  return currencyCode
    ? new Intl.NumberFormat(locale, {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 0,
      }).format(value)
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
        value,
      );
}

export function PurchaseOrderWorkspace() {
  const { locale, t } = usePreferences();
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
      setActionMessage(
        t("Purchase Order {number} moved to {status}.", {
          number: poNumber,
          status: t(status),
        }),
      );
    },
    onError: (cause) => {
      setActionMessage(null);
      setActionError(
        cause instanceof Error
          ? cause.message
          : t("Unable to update Purchase Order lifecycle"),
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
      setActionMessage(
        t("Purchase Order {number} cancelled.", { number: poNumber }),
      );
    },
    onError: (cause) => {
      setActionMessage(null);
      setActionError(
        cause instanceof Error
          ? cause.message
          : t("Unable to cancel Purchase Order"),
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
        onRetry={
          [
            suppliersQuery.error,
            warehousesQuery.error,
            inventoryQuery.error,
            ordersQuery.error,
          ].some((error) => error instanceof ApiError && error.status === 403)
            ? undefined
            : () => {
                if (suppliersQuery.isError) void suppliersQuery.refetch();
                if (warehousesQuery.isError) void warehousesQuery.refetch();
                if (inventoryQuery.isError) void inventoryQuery.refetch();
                if (ordersQuery.isError) void ordersQuery.refetch();
              }
        }
        isRetrying={
          suppliersQuery.isRefetching ||
          warehousesQuery.isRefetching ||
          inventoryQuery.isRefetching ||
          ordersQuery.isRefetching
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
              <TableActionButton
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
                className="text-primary disabled:cursor-not-allowed"
              >
                {statusMutation.isPending &&
                statusMutation.variables?.id === order.id &&
                statusMutation.variables.status === nextStatus
                  ? "Updating..."
                  : purchaseOrderTransitionLabel(nextStatus)}
              </TableActionButton>
            ))
          : null}
        {canReceiveOrder ? (
          <TableActionButton
            type="button"
            onClick={() =>
              router.push(
                `/app/purchase-orders/${order.id}#receive-purchase-order`,
              )
            }
            className="text-primary"
          >
            Receive
          </TableActionButton>
        ) : null}
        {canCancelOrder ? (
          <TableActionButton
            type="button"
            disabled={statusMutation.isPending || cancelMutation.isPending}
            onClick={() => {
              if (
                !window.confirm(
                  t("Cancel Purchase Order {number}?", {
                    number: order.poNumber,
                  }),
                )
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
            className="text-destructive disabled:cursor-not-allowed"
          >
            {cancelMutation.isPending &&
            cancelMutation.variables?.id === order.id
              ? "Cancelling..."
              : "Cancel"}
          </TableActionButton>
        ) : null}
        {!canChangeStatus && !canReceiveOrder && !canCancelOrder ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <Card as="div" className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {t("Purchase Order transactions")}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            {t("Backend-authoritative supplier orders and lifecycle state.")}
          </p>
        </div>
        {canCreate ? (
          <Button
            type="button"
            onClick={() => setIsCreateOpen((open) => !open)}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
          >
            {isCreateOpen ? "Close form" : "New Purchase Order"}
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </Card>
      {isCreateOpen && canCreate ? (
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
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
        </Card>
      ) : null}
      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              {t("Purchase Order register")}
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              {t("Search, review, and manage supplier orders in this tenant.")}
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
              {t("Search Purchase Orders")}
            </label>
            <Input
              id="purchase-order-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              maxLength={100}
              placeholder="PO number or supplier"
              className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-base sm:h-10 sm:w-64 sm:flex-none sm:text-sm"
            />
            <Button
              type="submit"
              className="h-11 shrink-0 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground sm:h-10"
            >
              Search
            </Button>
          </form>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Status")}
            <Select
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as PurchaseOrderStatus | "");
              }}
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            >
              <option value="">All statuses</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Created from")}
            <DatePicker
              id="purchase-orders-created-from"
              value={fromDate}
              max={toDate || undefined}
              onValueChange={(value) => {
                setPage(1);
                setFromDate(value);
              }}
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            />
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Created to")}
            <DatePicker
              id="purchase-orders-created-to"
              value={toDate}
              min={fromDate || undefined}
              onValueChange={(value) => {
                setPage(1);
                setToDate(value);
              }}
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            />
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Sort by")}
            <Select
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
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            >
              <option value="createdAt">Created date</option>
              <option value="expectedDeliveryDate">Expected delivery</option>
              <option value="totalAmount">Total amount</option>
              <option value="poNumber">PO number</option>
            </Select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Sort order")}
            <Select
              value={sortOrder}
              onChange={(event) => {
                setPage(1);
                setSortOrder(event.target.value === "asc" ? "asc" : "desc");
              }}
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </Select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Rows per page")}
            <Select
              aria-label="Purchase Order rows per page"
              value={pageSize}
              onChange={(event) => {
                setPage(1);
                setPageSize(Number(event.target.value));
              }}
              className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
            >
              {[10, 20, 50].map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {invalidDateRange ? (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {t("The start date must not be later than the end date.")}
          </p>
        ) : null}
        {actionMessage ? (
          <p role="status" className="mb-3 text-sm text-[var(--muted-foreground)]">
            {actionMessage}
          </p>
        ) : null}
        {actionError ? (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {t(actionError)}
          </p>
        ) : null}
        {!orders.length ? (
          <EmptyState
            title={
              search || status || fromDate || toDate
                ? "No Purchase Orders match these filters"
                : "No Purchase Orders yet"
            }
            description={
              search || status || fromDate || toDate
                ? "Try changing or clearing the search, status, or date range."
                : canCreate
                  ? "Create a Purchase Order to track supplier orders and receiving."
                  : "Purchase Orders are visible here once created by an authorized user."
            }
            action={
              search || status || fromDate || toDate ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPage(1);
                    setSearchDraft("");
                    setSearch("");
                    setStatus("");
                    setFromDate("");
                    setToDate("");
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <Card as="div" className="mt-4 hidden overflow-hidden rounded-xl border border-border bg-card md:block">
              <div className="overflow-x-auto">
                <Table className="min-w-full text-left text-sm">
                  <TableHeader className="bg-muted text-muted-foreground">
                    <TableRow>
                      {[
                        "PO number",
                        "Supplier",
                        "Warehouse",
                        "Total",
                        "Status",
                        "Created",
                        "Actions",
                      ].map((heading) => (
                        <TableHead
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {t(heading)}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((order) => (
                      <TableRow
                        key={order.id}
                        className="border-t border-border transition-colors hover:bg-muted/50"
                      >
                        <TableCell className="px-4 py-4">
                          <Link
                            href={`/app/purchase-orders/${order.id}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {order.poNumber}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {order.id}
                          </p>
                        </TableCell>
                        <TableCell className="px-4 py-4 text-muted-foreground">
                          {order.Supplier?.name ?? order.supplierId}
                        </TableCell>
                        <TableCell className="px-4 py-4 text-muted-foreground">
                          {order.Warehouse?.name ?? order.warehouseId ?? "-"}
                        </TableCell>
                        <TableCell className="px-4 py-4 font-medium text-foreground">
                          {formatAmount(
                            order.totalAmount,
                            order.currencyCode,
                            getIntlLocale(locale),
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-4">
                          <StatusBadge tone={statusTone(order.status)}>
                            {order.status}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-4 py-4 text-muted-foreground">
                          {new Date(order.createdAt).toLocaleDateString(
                            getIntlLocale(locale),
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-4">
                          {renderOrderActions(order)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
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
                        {formatAmount(
                          order.totalAmount,
                          order.currencyCode,
                          getIntlLocale(locale),
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--muted-foreground)]">
                        Created
                      </dt>
                      <dd className="mt-1 font-medium text-[var(--foreground)]">
                        {new Date(order.createdAt).toLocaleDateString(
                          getIntlLocale(locale),
                        )}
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
              {t("Total purchase orders: {count}", {
                count: pagination.total,
              })}
            </span>
            <Pagination
              page={page}
              pageCount={Math.max(pagination.pages, 1)}
              onPageChange={setPage}
              disabled={ordersQuery.isFetching}
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}
