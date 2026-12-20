"use client";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { DateRangePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import Link from "next/link";
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  getPurchasePriceVariances,
  purchaseOrderKeys,
} from "@/features/erp/purchase-orders/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

function formatCurrency(value: number | string, currencyCode: string | null) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return currencyCode
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }).format(amount)
    : new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 2,
      }).format(amount);
}

export function PurchasePriceVarianceReport() {
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "purchase_order.read");
  const [page, setPage] = useState(1);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const pageSize = 20;
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const filters = {
    skip: (page - 1) * pageSize,
    take: pageSize,
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
  };
  const query = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.priceVariances(tenantId, filters)
      : ["purchase-orders", "unauthenticated", "price-variances"],
    queryFn: () => getPurchasePriceVariances(token as string, filters),
    enabled: Boolean(token && tenantId && canRead && !invalidDateRange),
    staleTime: 30_000,
  });

  if (!canRead) return null;
  if (query.isPending) {
    return (
      <section className="h-48 animate-pulse rounded-xl border border-border bg-card" />
    );
  }
  if (query.isError) {
    return (
      <UnavailableState
        title="Unable to load purchase price variances"
        description={
          query.error instanceof ApiError && query.error.status === 403
            ? "Your session is not authorized to view purchase price variances."
            : "The variance report could not be reached. No accounting entries were created."
        }
      />
    );
  }

  const report = query.data;
  return (
    <Card className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionHeader
            eyebrow="Variance analysis"
            title="Standard-cost receipts"
          />
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Variance is actual PO unit price minus the standard cost captured at
            receipt, multiplied by received quantity. Positive amounts are
            unfavorable; negative amounts are favorable. This operational
            register is not posted to accounting.
          </p>
        </div>
        <StatusBadge tone="warning">Not posted to accounting</StatusBadge>
      </div>

      <DateRangePicker
        startId="variance-receipt-from"
        endId="variance-receipt-to"
        startLabel="Receipt from"
        endLabel="Receipt to"
        startValue={fromDate}
        endValue={toDate}
        onStartValueChange={(value) => {
          setPage(1);
          setFromDate(value);
        }}
        onEndValueChange={(value) => {
          setPage(1);
          setToDate(value);
        }}
        className="max-w-xl"
      />
      {invalidDateRange ? (
        <p role="alert" className="text-sm text-destructive">
          The start date must not be later than the end date.
        </p>
      ) : null}

      {report.totals.length ? (
        <div className="flex flex-wrap gap-3">
          {report.totals.map((total) => (
            <div
              key={total.currencyCode ?? "no-currency"}
              className="rounded-xl border border-border px-4 py-3"
            >
              <p className="text-xs text-muted-foreground">
                {total.currencyCode ?? "Unspecified currency"} · {total.count}{" "}
                receipt lines · total variance
              </p>
              <p className="mt-1 text-lg font-semibold text-foreground">
                {formatCurrency(total.varianceAmount, total.currencyCode)}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {!report.data.length ? (
        <EmptyState
          title="No standard-cost variances"
          description="No standard-cost purchase receipts were found for this tenant and date range."
        />
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-full text-left text-sm">
            <TableHeader className="bg-muted text-muted-foreground">
              <TableRow>
                {[
                  "Receipt date",
                  "Purchase order",
                  "Supplier",
                  "Inventory item",
                  "Warehouse",
                  "Quantity",
                  "Standard",
                  "Actual",
                  "Variance",
                  "Posting",
                ].map((heading) => (
                  <TableHead
                    key={heading}
                    className="whitespace-nowrap px-3 py-3 text-xs font-semibold uppercase tracking-wide"
                  >
                    {heading}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.data.map((entry) => {
                const variance = Number(entry.varianceAmount);
                return (
                  <TableRow key={entry.id} className="border-t border-border">
                    <TableCell className="whitespace-nowrap px-3 py-3 text-muted-foreground">
                      {new Date(entry.Receipt.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <Link
                        href={`/app/purchase-orders/${entry.PurchaseOrder.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {entry.PurchaseOrder.poNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      {entry.PurchaseOrder.Supplier.name}
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <span className="font-medium">
                        {entry.InventoryItem.name}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {entry.InventoryItem.code}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      {entry.Warehouse?.name ?? "Unassigned"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3">
                      {entry.quantity} {entry.InventoryItem.unit ?? ""}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3">
                      {formatCurrency(
                        entry.standardUnitCost,
                        entry.currencyCode,
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3">
                      {formatCurrency(entry.actualUnitCost, entry.currencyCode)}
                    </TableCell>
                    <TableCell
                      className={`whitespace-nowrap px-3 py-3 font-semibold ${
                        variance > 0
                          ? "text-destructive"
                          : variance < 0
                            ? "text-success"
                            : "text-foreground"
                      }`}
                    >
                      {formatCurrency(entry.varianceAmount, entry.currencyCode)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3">
                      <StatusBadge tone="warning">Not posted</StatusBadge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {report.pagination.total > 0 ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            {report.pagination.total} receipt lines
          </span>
          <Pagination
            page={page}
            pageCount={Math.max(report.pagination.pages, 1)}
            onPageChange={setPage}
            disabled={query.isFetching}
          />
        </div>
      ) : null}
    </Card>
  );
}
