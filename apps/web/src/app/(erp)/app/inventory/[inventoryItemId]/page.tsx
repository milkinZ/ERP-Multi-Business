"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import {
  EmptyState,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getInventoryHistoryForItem,
  getInventoryItem,
  inventoryKeys,
  type InventoryHistoryQuery,
  type InventoryMovementType,
} from "@/features/erp/inventory/api/queries";
import { InventoryStockBalances } from "@/features/erp/inventory/components/inventory-stock-balances";
import { InventoryValuationSettings } from "@/features/erp/inventory/components/inventory-valuation-settings";
import { useAuthStore } from "@/stores/auth.store";

export default function InventoryDetailPage() {
  const params = useParams<{ inventoryItemId: string }>();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const canAdjust = hasPermission(session, "inventory.adjust");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<InventoryMovementType | "">("");
  const [sortBy, setSortBy] =
    useState<NonNullable<InventoryHistoryQuery["sortBy"]>>("createdAt");
  const [sortOrder, setSortOrder] =
    useState<NonNullable<InventoryHistoryQuery["sortOrder"]>>("desc");
  const movementTypes: InventoryMovementType[] = [
    "STOCK_IN",
    "SALE",
    "WASTE",
    "ADJUSTMENT",
    "RETURN",
    "STOCK_OUT",
    "PURCHASE",
    "CONSUMPTION",
    "PRODUCTION",
    "TRANSFER",
  ];
  const historyQueryParams: InventoryHistoryQuery = {
    page,
    limit,
    ...(search ? { search } : {}),
    ...(type ? { type } : {}),
    sortBy,
    sortOrder,
  };

  const itemQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.item(tenantId, params.inventoryItemId)
      : ["inventory-item", "unauthenticated", params.inventoryItemId],
    queryFn: () => getInventoryItem(token as string, params.inventoryItemId),
    enabled: Boolean(token && tenantId && canRead && params.inventoryItemId),
    staleTime: 15_000,
  });

  const historyQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.itemHistory(
          tenantId,
          params.inventoryItemId,
          historyQueryParams,
        )
      : ["inventory-history", "unauthenticated", params.inventoryItemId],
    queryFn: () =>
      getInventoryHistoryForItem(
        token as string,
        params.inventoryItemId,
        historyQueryParams,
      ),
    enabled: Boolean(token && tenantId && canRead && params.inventoryItemId),
    staleTime: 15_000,
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Inventory access is restricted"
        description="Your current tenant session does not include the inventory.read permission."
      />
    );
  }

  if (itemQuery.isPending || historyQuery.isPending) {
    return (
      <div className="h-48 animate-pulse rounded-xl border border-border bg-[var(--panel)]" />
    );
  }

  if (itemQuery.isError || historyQuery.isError) {
    const cause = itemQuery.isError ? itemQuery.error : historyQuery.error;
    const message =
      cause instanceof ApiError && cause.status === 403
        ? "Your session is not authorized to view this inventory record."
        : "The inventory detail API could not be reached.";

    return (
      <UnavailableState
        title="Unable to load inventory item"
        description={message}
      />
    );
  }

  const item = itemQuery.data;
  if (!item) {
    return (
      <UnavailableState
        title="Inventory item not found"
        description="The API returned no inventory item for this route."
      />
    );
  }

  const movements = historyQuery.data?.data ?? [];
  const pagination = historyQuery.data?.pagination;

  return (
    <>
      <PageHeader
        eyebrow="Tenant application / stock"
        title={item.name}
        description="Inventory identity, stock balances, valuation, and movement history."
        actions={
          <>
            <StatusBadge tone={item.isActive ? "success" : "neutral"}>
              {item.isActive ? "Active" : "Archived"}
            </StatusBadge>
            {canAdjust && item.isActive ? (
              <Link
                href={`/app/inventory/${item.id}/edit`}
                className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Edit item
              </Link>
            ) : null}
            <Link
              href="/app/inventory"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to inventory
            </Link>
          </>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Item type"
          value={item.type}
          detail="Inventory classification"
          tone="info"
        />
        <MetricCard
          title="Stock unit"
          value={item.unit ?? "Not set"}
          detail="Unit used for stock tracking"
          tone="neutral"
        />
        <MetricCard
          title="Catalog status"
          value={item.isActive ? "Active" : "Archived"}
          detail={
            item.isActive
              ? "Available for new inventory operations."
              : "Historical stock and movement records are retained."
          }
          tone={item.isActive ? "success" : "neutral"}
        />
      </section>

      <InventoryStockBalances inventoryItemId={item.id} />
      <InventoryValuationSettings inventoryItemId={item.id} />

      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Item information" title="Catalog Record" />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Code
            </dt>
            <dd className="mt-1 break-words text-sm font-semibold text-[var(--foreground)]">
              {item.code}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Item ID
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {item.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Created
            </dt>
            <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
              {new Intl.DateTimeFormat("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(item.createdAt))}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Tenant
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {item.tenantId}
            </dd>
          </div>
        </dl>
        <div className="mt-6 border-t border-[var(--border)] pt-5">
          <h3 className="text-xs font-medium text-[var(--muted-foreground)]">
            Description
          </h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
            {item.description?.trim() || "No description has been added."}
          </p>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Movement history
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Review recorded movements for this inventory item.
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
            <label className="sr-only" htmlFor="item-history-search">
              Search movement history
            </label>
            <input
              id="item-history-search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              maxLength={100}
              placeholder="Search movement note"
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
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4">
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Sort by
            <select
              aria-label="Sort movement history by"
              value={sortBy}
              onChange={(event) => {
                setPage(1);
                setSortBy(
                  (["createdAt", "quantity", "type"] as const).find(
                    (value) => value === event.target.value,
                  ) ?? "createdAt",
                );
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="createdAt">Created date</option>
              <option value="quantity">Quantity</option>
              <option value="type">Movement type</option>
            </select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Order
            <select
              aria-label="Inventory history sort order"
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
            Movement type
            <select
              aria-label="Movement type"
              value={type}
              onChange={(event) => {
                setPage(1);
                setType(
                  movementTypes.find(
                    (movementType) => movementType === event.target.value,
                  ) ?? "",
                );
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              <option value="">All movement types</option>
              {movementTypes.map((movementType) => (
                <option key={movementType} value={movementType}>
                  {movementType}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0 text-xs font-medium text-muted-foreground">
            Rows per page
            <select
              aria-label="Movement history rows per page"
              value={limit}
              onChange={(event) => {
                setPage(1);
                setLimit(Number(event.target.value));
              }}
              className="mt-1 block h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground"
            >
              {[10, 20, 50].map((pageLimit) => (
                <option key={pageLimit} value={pageLimit}>
                  {pageLimit}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!movements.length ? (
          <div className="mt-4">
            <EmptyState
              title={
                pagination?.total
                  ? "No movements on this page"
                  : "No movement history found"
              }
              description={
                search || type
                  ? "No movements match the selected search and filters."
                  : "No movement history has been recorded for this inventory item."
              }
            />
          </div>
        ) : (
          <>
            <section className="mt-4 hidden overflow-hidden rounded-2xl border border-[var(--border)] md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <tr>
                      {["Operation", "Note", "Quantity", "Recorded"].map(
                        (heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((movement) => (
                      <tr
                        key={movement.id}
                        className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                      >
                        <td className="px-4 py-4">
                          <StatusBadge
                            tone={
                              movement.referenceType === "MANUAL_REVERSAL"
                                ? "info"
                                : movement.type === "WASTE"
                                  ? "danger"
                                  : "neutral"
                            }
                          >
                            {movement.type.replaceAll("_", " ")}
                          </StatusBadge>
                          {movement.referenceType === "MANUAL_REVERSAL" ? (
                            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                              Reversal entry
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {movement.note ?? "No note provided"}
                        </td>
                        <td className="px-4 py-4 font-medium text-[var(--foreground)]">
                          {movement.quantity} {movement.unit ?? ""}
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {new Date(movement.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {movements.map((movement) => (
                <article
                  key={movement.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors hover:border-[var(--primary)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <StatusBadge
                      tone={
                        movement.referenceType === "MANUAL_REVERSAL"
                          ? "info"
                          : movement.type === "WASTE"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {movement.type.replaceAll("_", " ")}
                    </StatusBadge>
                    <span className="text-right text-xs text-[var(--muted-foreground)]">
                      {new Date(movement.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-[var(--muted-foreground)]">
                    {movement.note ?? "No note provided"}
                  </p>
                  {movement.referenceType === "MANUAL_REVERSAL" ? (
                    <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                      Reversal entry
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs font-medium text-[var(--foreground)]">
                    Quantity: {movement.quantity} {movement.unit ?? ""}
                  </p>
                </article>
              ))}
            </section>
          </>
        )}
        <div className="mt-4 flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
          <span>
            {pagination?.total ?? 0} movements · Page {page} of{" "}
            {Math.max(pagination?.totalPages ?? 1, 1)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || historyQuery.isFetching}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={
                page >= (pagination?.totalPages ?? 0) || historyQuery.isFetching
              }
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
