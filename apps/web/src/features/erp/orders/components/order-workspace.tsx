"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { FilterBar } from "@/components/ui/filter-bar";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { getIntlLocale } from "@/lib/i18n";
import { hasPermission } from "@/lib/permissions";
import { usePreferences } from "@/providers/preferences-provider";
import { useAuthStore } from "@/stores/auth.store";
import {
  getOrders,
  orderKeys,
  type OrderStatus,
  type PaymentStatus,
  type SalesOrderFilters,
} from "@/features/erp/orders/api/queries";
import { OrderForm } from "@/features/erp/orders/components/order-form";
import { getAllOutlets, outletKeys } from "@/features/erp/outlets/api/queries";

const orderStatuses: OrderStatus[] = [
  "PENDING",
  "PAID",
  "IN_PROGRESS",
  "READY",
  "COMPLETED",
  "CANCELLED",
];
const paymentStatuses: PaymentStatus[] = [
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
];

function statusTone(status: string) {
  if (status === "PAID" || status === "COMPLETED") return "success" as const;
  if (status === "CANCELLED") return "danger" as const;
  if (status === "IN_PROGRESS" || status === "READY") return "info" as const;
  return "warning" as const;
}

function paymentTone(status: PaymentStatus) {
  if (status === "PAID") return "success" as const;
  if (status === "FAILED") return "danger" as const;
  if (status === "REFUNDED") return "info" as const;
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
    : new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

export function OrderWorkspace() {
  const { locale, t } = usePreferences();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const isTenantLevel =
    session?.scope === "tenant" &&
    (session.outletId === null || session.outletId === undefined);
  const canFilterOutlets =
    isTenantLevel && hasPermission(session, "outlet.read");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "">("");
  const [outletId, setOutletId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] =
    useState<NonNullable<SalesOrderFilters["sortBy"]>>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const activeOutletId = canFilterOutlets ? outletId : "";
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const filters: SalesOrderFilters = {
    ...(status ? { status } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(activeOutletId ? { outletId: activeOutletId } : {}),
    ...(search ? { search } : {}),
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
    sortBy,
    sortOrder,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
  const hasAppliedFilters = Boolean(
    status || paymentStatus || activeOutletId || search || fromDate || toDate,
  );
  const hasFilterInput = hasAppliedFilters || Boolean(searchDraft);

  const outletsQuery = useQuery({
    queryKey: tenantId
      ? outletKeys.list(tenantId, {
          status: "ALL",
          limit: 100,
          sortBy: "name",
          sortOrder: "asc",
        })
      : ["outlets", "unauthenticated"],
    queryFn: () => getAllOutlets(token as string, { status: "ALL" }),
    enabled: Boolean(token && tenantId && canFilterOutlets),
    staleTime: 60_000,
  });
  const query = useQuery({
    queryKey: tenantId
      ? orderKeys.list(tenantId, session?.outletId ?? null, filters)
      : ["orders", "unauthenticated", filters],
    queryFn: () => getOrders(token as string, filters),
    enabled: Boolean(token && tenantId && !invalidDateRange),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (query.data && page > Math.max(query.data.pagination.pages, 1)) {
      setPage(Math.max(query.data.pagination.pages, 1));
    }
  }, [page, query.data]);

  const orders = query.data?.data ?? [];
  const total = query.data?.pagination.total ?? 0;
  const pageCount = query.data?.pagination.pages ?? 0;
  const firstResult = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastResult = Math.min(page * pageSize, total);

  const clearFilters = () => {
    setPage(1);
    setStatus("");
    setPaymentStatus("");
    setOutletId("");
    setSearchDraft("");
    setSearch("");
    setFromDate("");
    setToDate("");
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Sales orders"
        action={
          <Button
            type="button"
            onClick={() => setIsCreateOpen((open) => !open)}
            className="rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {isCreateOpen ? "Close form" : "New order"}
          </Button>
        }
      />
      {isCreateOpen ? (
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <SectionHeader title="Create order" />
          <OrderForm onCreated={() => setIsCreateOpen(false)} />
        </Card>
      ) : null}
      <FilterBar
        label={t("Order filters")}
        actions={
          hasFilterInput ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          ) : undefined
        }
      >
        <form
          className="min-w-0 sm:col-span-2 lg:col-span-3"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchDraft.trim());
          }}
        >
          <label
            htmlFor="orders-search"
            className="block text-xs font-medium text-muted-foreground"
          >
            {t("Search orders")}
          </label>
          <div className="mt-1 flex min-w-0 gap-2">
            <div className="min-w-0 flex-1">
              <SearchInput
                id="orders-search"
                label={t("Search orders")}
                value={searchDraft}
                onValueChange={setSearchDraft}
                onClear={() => {
                  setSearchDraft("");
                  setSearch("");
                  setPage(1);
                }}
                maxLength={100}
                placeholder="Order number or ID"
                className="h-11 text-base sm:text-sm"
              />
            </div>
            <Button type="submit" className="min-h-11 shrink-0 rounded-lg px-4">
              Search
            </Button>
          </div>
        </form>
        <label className="block min-w-0 text-xs font-medium text-muted-foreground">
          {t("Status")}
          <Select
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as OrderStatus | "");
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          >
            <option value="">All statuses</option>
            {orderStatuses.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </label>
        <label className="block min-w-0 text-xs font-medium text-muted-foreground">
          {t("Payment status")}
          <Select
            value={paymentStatus}
            onChange={(event) => {
              setPage(1);
              setPaymentStatus(event.target.value as PaymentStatus | "");
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          >
            <option value="">All payment statuses</option>
            {paymentStatuses.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </label>
        <label
          htmlFor="orders-created-from"
          className="block min-w-0 text-xs font-medium text-muted-foreground"
        >
          {t("Created from")}
          <DatePicker
            id="orders-created-from"
            value={fromDate}
            max={toDate || undefined}
            onValueChange={(value) => {
              setPage(1);
              setFromDate(value);
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          />
        </label>
        <label
          htmlFor="orders-created-to"
          className="block min-w-0 text-xs font-medium text-muted-foreground"
        >
          {t("Created to")}
          <DatePicker
            id="orders-created-to"
            value={toDate}
            min={fromDate || undefined}
            onValueChange={(value) => {
              setPage(1);
              setToDate(value);
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          />
        </label>
        {canFilterOutlets ? (
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            {t("Outlet")}
            <Select
              value={outletId}
              onChange={(event) => {
                setPage(1);
                setOutletId(event.target.value);
              }}
              disabled={outletsQuery.isPending || outletsQuery.isError}
              className="mt-1 block min-h-11 w-full text-base sm:text-sm"
            >
              <option value="">All outlets</option>
              {(outletsQuery.data ?? []).map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <label className="block min-w-0 text-xs font-medium text-muted-foreground">
          {t("Sort by")}
          <Select
            value={sortBy}
            onChange={(event) => {
              setPage(1);
              const allowed = [
                "createdAt",
                "orderNumber",
                "totalAmount",
                "status",
              ] as const;
              setSortBy(
                allowed.find((value) => value === event.target.value) ??
                  "createdAt",
              );
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          >
            <option value="createdAt">Created date</option>
            <option value="orderNumber">Order number</option>
            <option value="totalAmount">Total amount</option>
            <option value="status">Status</option>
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
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </Select>
        </label>
        <label className="block min-w-0 text-xs font-medium text-muted-foreground">
          {t("Rows per page")}
          <Select
            aria-label="Order rows per page"
            value={pageSize}
            onChange={(event) => {
              setPage(1);
              setPageSize(Number(event.target.value));
            }}
            className="mt-1 block min-h-11 w-full text-base sm:text-sm"
          >
            {[10, 20, 50].map((limit) => (
              <option key={limit} value={limit}>
                {limit}
              </option>
            ))}
          </Select>
        </label>
      </FilterBar>
      {invalidDateRange ? (
        <p role="alert" className="text-sm text-destructive">
          {t("The start date must not be later than the end date.")}
        </p>
      ) : null}
      {canFilterOutlets && outletsQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t(
            "Outlet options could not be loaded. Orders remain limited to your current tenant scope.",
          )}
        </p>
      ) : null}
      {!token || !tenantId ? (
        <UnavailableState
          title="Unable to load orders"
          description="A tenant session is required to load sales orders."
        />
      ) : invalidDateRange ? null : query.isPending ? (
        <Card
          aria-busy="true"
          className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
        >
          <p className="sr-only" role="status">
            {t("Loading sales orders")}
          </p>
          <div className="h-5 w-48 animate-pulse rounded bg-[var(--muted)]" />
          <div className="h-12 animate-pulse rounded bg-[var(--muted)]" />
          <div className="h-12 animate-pulse rounded bg-[var(--muted)]" />
        </Card>
      ) : query.isError ? (
        <UnavailableState
          title="Unable to load orders"
          description={
            query.error instanceof ApiError && query.error.status === 403
              ? "Your session is not authorized to view orders."
              : "Orders could not be loaded for these filters. No placeholder records are shown."
          }
          onRetry={
            query.error instanceof ApiError && query.error.status === 403
              ? undefined
              : () => void query.refetch()
          }
          isRetrying={query.isRefetching}
        />
      ) : !orders.length ? (
        <EmptyState
          title={
            hasAppliedFilters
              ? "No orders match these filters"
              : "No orders yet"
          }
          description={
            hasAppliedFilters
              ? "Try changing or clearing the search, status, payment, date, or outlet filters."
              : "Create an order to begin tracking sales in this workspace."
          }
          action={
            hasAppliedFilters ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)]">
          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[760px] text-left text-sm">
              <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                <TableRow>
                  {[
                    "Order",
                    "Items",
                    "Total",
                    "Status",
                    "Payment status",
                    "Created",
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
                    className="border-t border-[var(--border)] hover:bg-[var(--muted)]/50"
                  >
                    <TableCell className="px-4 py-4">
                      <Link
                        href={`/app/orders/${order.id}`}
                        className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                        {order.id}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                      {order.SalesOrderItem.length}
                    </TableCell>
                    <TableCell className="px-4 py-4 font-medium tabular-nums">
                      {formatAmount(
                        order.totalAmount,
                        order.currencyCode,
                        getIntlLocale(locale),
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-4">
                      <StatusBadge tone={statusTone(order.status)}>
                        {t(order.status)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="px-4 py-4">
                      <StatusBadge tone={paymentTone(order.paymentStatus)}>
                        {t(order.paymentStatus)}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                      {new Date(order.createdAt).toLocaleString(
                        getIntlLocale(locale),
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="divide-y divide-[var(--border)] md:hidden">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/app/orders/${order.id}`}
                className="block p-4 hover:bg-[var(--muted)]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{order.orderNumber}</p>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      {t(
                        order.SalesOrderItem.length === 1
                          ? "{count} item"
                          : "{count} items",
                        { count: order.SalesOrderItem.length },
                      )}
                    </p>
                  </div>
                  <StatusBadge tone={statusTone(order.status)}>
                    {t(order.status)}
                  </StatusBadge>
                </div>
                <p className="mt-4 text-lg font-semibold tabular-nums">
                  {formatAmount(
                    order.totalAmount,
                    order.currencyCode,
                    getIntlLocale(locale),
                  )}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone={paymentTone(order.paymentStatus)}>
                    {t(order.paymentStatus)}
                  </StatusBadge>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {new Date(order.createdAt).toLocaleString(
                      getIntlLocale(locale),
                    )}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="space-y-3 border-t border-[var(--border)] p-4">
            <p
              className="text-sm text-[var(--muted-foreground)]"
              aria-live="polite"
            >
              {t("Showing {start}-{end} of {total} orders", {
                start: firstResult,
                end: lastResult,
                total,
              })}
            </p>
            <Pagination
              page={page}
              pageCount={pageCount}
              onPageChange={setPage}
              disabled={query.isFetching}
              label={t("Order list pagination")}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
