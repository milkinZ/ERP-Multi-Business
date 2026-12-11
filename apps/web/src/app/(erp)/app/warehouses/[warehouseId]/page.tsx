"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  EmptyState,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  getWarehouse,
  getWarehouseAnalytics,
  getWarehouseStocks,
  getWarehouseValuation,
  removeWarehouse,
  updateWarehouse,
  warehouseKeys,
} from "@/features/erp/warehouses/api/queries";
import {
  getInventoryHistory,
  inventoryKeys,
  type InventoryHistoryQuery,
  type InventoryMovementType,
} from "@/features/erp/inventory/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

function formatNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 4 }).format(
    Number(value),
  );
}

function formatDate(value?: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function WarehouseDetailPage() {
  const { warehouseId } = useParams<{ warehouseId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "warehouse.read");
  const canUpdate = hasPermission(session, "warehouse.update");
  const canDelete = hasPermission(session, "warehouse.delete");
  const canReadInventory = hasPermission(session, "inventory.read");
  const canReadAnalytics = hasPermission(session, "analytics.read");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stockPage, setStockPage] = useState(1);
  const [stockSearchDraft, setStockSearchDraft] = useState("");
  const [stockSearch, setStockSearch] = useState("");
  const [movementPage, setMovementPage] = useState(1);
  const [movementSearchDraft, setMovementSearchDraft] = useState("");
  const [movementSearch, setMovementSearch] = useState("");
  const [movementType, setMovementType] = useState<InventoryMovementType | "">(
    "",
  );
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
  const movementQueryParams: InventoryHistoryQuery = {
    page: movementPage,
    limit: 20,
    warehouseId,
    ...(movementSearch ? { search: movementSearch } : {}),
    ...(movementType ? { type: movementType } : {}),
  };
  const query = useQuery({
    queryKey: tenantId
      ? warehouseKeys.detail(tenantId, warehouseId)
      : ["warehouses", "unauthenticated", warehouseId],
    queryFn: () => getWarehouse(token as string, warehouseId),
    enabled: Boolean(token && tenantId && canRead && warehouseId),
    staleTime: 60_000,
  });
  const stocksQuery = useQuery({
    queryKey:
      tenantId && warehouseId
        ? warehouseKeys.stocks(tenantId, warehouseId, stockPage, stockSearch)
        : ["warehouses", "unauthenticated", warehouseId, "stocks"],
    queryFn: () =>
      getWarehouseStocks(token as string, warehouseId, {
        page: stockPage,
        limit: 20,
        search: stockSearch || undefined,
      }),
    enabled: Boolean(token && tenantId && canRead && warehouseId),
    staleTime: 15_000,
  });
  const analyticsQuery = useQuery({
    queryKey: tenantId
      ? [...warehouseKeys.detail(tenantId, warehouseId), "analytics"]
      : ["warehouses", "unauthenticated", warehouseId, "analytics"],
    queryFn: () => getWarehouseAnalytics(token as string, warehouseId),
    enabled: Boolean(token && tenantId && canReadAnalytics && warehouseId),
    staleTime: 30_000,
  });
  const valuationQuery = useQuery({
    queryKey: tenantId
      ? [...warehouseKeys.detail(tenantId, warehouseId), "valuation"]
      : ["warehouses", "unauthenticated", warehouseId, "valuation"],
    queryFn: () => getWarehouseValuation(token as string, warehouseId),
    enabled: Boolean(token && tenantId && canReadInventory && warehouseId),
    staleTime: 30_000,
  });
  const movementsQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.history(tenantId, movementQueryParams)
      : ["inventory-history", "unauthenticated", warehouseId],
    queryFn: () => getInventoryHistory(token as string, movementQueryParams),
    enabled: Boolean(
      token && tenantId && canRead && canReadInventory && warehouseId,
    ),
    staleTime: 15_000,
  });

  const invalidateWarehouse = async () => {
    if (!tenantId) return;
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: warehouseKeys.all(tenantId),
      }),
      queryClient.invalidateQueries({
        queryKey: warehouseKeys.detail(tenantId, warehouseId),
      }),
    ]);
  };
  const statusMutation = useMutation({
    mutationFn: (isActive: boolean) => {
      if (!token) throw new Error("Authentication required");
      return updateWarehouse(token, warehouseId, { isActive });
    },
    retry: 0,
    onSuccess: async (_warehouse, isActive) => {
      await invalidateWarehouse();
      setActionError(null);
      setActionMessage(
        isActive ? "Warehouse reactivated." : "Warehouse deactivated.",
      );
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to update warehouse.",
      );
    },
  });
  const removeMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return removeWarehouse(token, warehouseId);
    },
    retry: 0,
    onSuccess: async (result) => {
      await invalidateWarehouse();
      setActionError(null);
      if (result.deleted) {
        router.push("/app/warehouses");
        return;
      }
      setActionMessage(
        "Warehouse deactivated because operational history must be retained.",
      );
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to remove warehouse.",
      );
    },
  });

  if (!canRead) {
    return (
      <UnavailableState
        title="Warehouse access is restricted"
        description="Your current tenant session does not include the warehouse.read permission."
      />
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
        <div className="h-48 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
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
            : "The Warehouse detail API could not be reached."
        }
      />
    );
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Warehouse not found"
        description="The API returned no warehouse record for this tenant-scoped route."
      />
    );
  }

  const warehouse = query.data;
  const stockData = stocksQuery.data;
  const movementData = movementsQuery.data;
  const analytics = analyticsQuery.data;
  const valuation = valuationQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / warehouse"
        title={warehouse.name}
        description="Warehouse identity, stock valuation, and operational activity."
        actions={
          <>
            <StatusBadge tone={warehouse.isActive ? "success" : "neutral"}>
              {warehouse.isActive ? "Active" : "Inactive"}
            </StatusBadge>
            {canUpdate ? (
              <Link
                href={`/app/warehouses/${warehouse.id}/edit`}
                className="rounded-xl hover:cursor-pointer bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Edit warehouse
              </Link>
            ) : null}
            {canUpdate ? (
              <button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(!warehouse.isActive)}
                className="rounded-xl hover:cursor-pointer border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                {warehouse.isActive ? "Deactivate" : "Reactivate"}
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                disabled={removeMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Remove ${warehouse.name}? It will be deleted if unused or deactivated if it has operational history.`,
                    )
                  ) {
                    setActionMessage(null);
                    setActionError(null);
                    removeMutation.mutate();
                  }
                }}
                className="rounded-xl hover:cursor-pointer border border-[var(--danger)] px-4 py-2 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                Remove warehouse
              </button>
            ) : null}
            {canReadInventory ? (
              <Link
                href="/app/inventory/transfers"
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
              >
                Transfers
              </Link>
            ) : null}
            <Link
              href="/app/warehouses"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to warehouses
            </Link>
          </>
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {actionError}
        </p>
      ) : null}
      {actionMessage ? (
        <p role="status" className="text-sm text-[var(--muted-foreground)]">
          {actionMessage}
        </p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard
          title="Stock items"
          value={analytics ? String(analytics.stockItemCount) : "—"}
          detail={
            analytics
              ? "Items with a positive balance in this warehouse."
              : "Warehouse analytics are unavailable."
          }
          tone="info"
        />
        <MetricCard
          title="Inventory value"
          value={
            valuation?.status === "VALUED" && valuation.totalValue !== null
              ? `${valuation.currencyCode ? `${valuation.currencyCode} ` : ""}${formatNumber(valuation.totalValue)}`
              : valuation?.status === "NO_STOCK"
                ? "0"
                : valuation?.status === "INCOMPLETE"
                  ? "Incomplete"
                  : "—"
          }
          detail={
            valuation
              ? valuation.status === "INCOMPLETE"
                ? `${valuation.unvaluedItemCount} stock item(s) need valuation setup or opening costs.`
                : valuation.status === "NO_STOCK"
                  ? "No inventory stock is recorded at this warehouse."
                  : `${valuation.valuedItemCount} stock item(s) valued.`
              : "Inventory valuation access is unavailable."
          }
          tone={
            valuation?.status === "VALUED"
              ? "success"
              : valuation?.status === "INCOMPLETE"
                ? "warning"
                : "neutral"
          }
        />
        <MetricCard
          title="Movement history"
          value={analytics ? String(analytics.movementCount) : "—"}
          detail={
            analytics
              ? `Latest activity: ${formatDate(analytics.lastMovementAt)}`
              : "Warehouse analytics are unavailable."
          }
          tone="neutral"
        />
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SectionHeader eyebrow="Master data" title="Warehouse information" />
        <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Code
            </dt>
            <dd className="mt-1 break-words text-sm font-semibold text-[var(--foreground)]">
              {warehouse.code}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Warehouse ID
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {warehouse.id}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Created
            </dt>
            <dd className="mt-1 text-sm font-medium text-[var(--foreground)]">
              {formatDate(warehouse.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Outlet scope
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[var(--foreground)]">
              {warehouse.outletId || "Tenant-wide"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-foreground)]">
              Status
            </dt>
            <dd className="mt-1">
              <StatusBadge tone={warehouse.isActive ? "success" : "neutral"}>
                {warehouse.isActive ? "Active" : "Inactive"}
              </StatusBadge>
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader eyebrow="Warehouse analytics" title="Stock by unit" />
          {!canReadAnalytics ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Warehouse analytics require the analytics.read permission.
            </p>
          ) : analyticsQuery.isPending ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Loading warehouse analytics...
            </p>
          ) : analyticsQuery.isError ? (
            <p role="alert" className="text-sm text-[var(--danger)]">
              Warehouse analytics could not be loaded.
            </p>
          ) : analytics?.quantitiesByUnit.length ? (
            <div className="space-y-2">
              {analytics.quantitiesByUnit.map((group) => (
                <div
                  key={group.unit}
                  className="flex items-center justify-between gap-4 rounded-xl bg-[var(--muted)] p-4"
                >
                  <span className="text-sm font-medium text-[var(--foreground)]">
                    {group.unit}
                  </span>
                  <span className="text-sm font-semibold text-[var(--foreground)]">
                    {formatNumber(group.quantity)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No stock totals"
              description="No inventory stock quantities are recorded at this warehouse."
            />
          )}
        </section>

        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader eyebrow="Inventory valuation" title="Value by item" />
          {!canReadInventory ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Valuation details require the inventory.read permission.
            </p>
          ) : valuationQuery.isPending ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              Loading warehouse valuation...
            </p>
          ) : valuationQuery.isError ? (
            <p role="alert" className="text-sm text-[var(--danger)]">
              Warehouse valuation could not be loaded.
            </p>
          ) : valuation?.items.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                  <tr>
                    {["Inventory item", "Quantity", "Method", "Value"].map(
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
                  {valuation.items.map((item) => (
                    <tr
                      key={item.inventoryItemId}
                      className="border-t border-[var(--border)]"
                    >
                      <td className="px-3 py-3">
                        <Link
                          href={`/app/inventory/${item.inventoryItemId}`}
                          className="font-medium text-[var(--primary)] hover:underline"
                        >
                          {item.name}
                        </Link>
                        <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                          {item.code}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {formatNumber(item.quantity)} {item.unit ?? ""}
                      </td>
                      <td className="px-3 py-3 text-[var(--muted-foreground)]">
                        {item.valuationMethod?.replaceAll("_", " ") ??
                          "Not configured"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium">
                        {item.inventoryValue === null
                          ? "Not valued"
                          : `${valuation.currencyCode ? `${valuation.currencyCode} ` : ""}${formatNumber(item.inventoryValue)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No inventory to value"
              description="No inventory stock records are associated with this warehouse."
            />
          )}
        </section>
      </div>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Movement activity
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Tenant-scoped inventory movements recorded at this warehouse.
            </p>
          </div>
          {canReadInventory ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setMovementPage(1);
                setMovementSearch(movementSearchDraft.trim());
              }}
            >
              <label className="sr-only" htmlFor="warehouse-movement-search">
                Search movement history
              </label>
              <input
                id="warehouse-movement-search"
                value={movementSearchDraft}
                onChange={(event) => setMovementSearchDraft(event.target.value)}
                maxLength={100}
                placeholder="Item, code, or note"
                className="h-10 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
              />
              <button
                type="submit"
                className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
              >
                Search
              </button>
            </form>
          ) : null}
        </div>
        {!canReadInventory ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            Movement history requires the inventory.read permission.
          </p>
        ) : movementsQuery.isPending ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            Loading warehouse movement history...
          </p>
        ) : movementsQuery.isError ? (
          <p role="alert" className="text-sm text-[var(--danger)]">
            Unable to load tenant-scoped warehouse movement history.
          </p>
        ) : (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[var(--muted-foreground)]">
                Movement type
                <select
                  value={movementType}
                  onChange={(event) => {
                    setMovementPage(1);
                    setMovementType(
                      movementTypes.find(
                        (type) => type === event.target.value,
                      ) ?? "",
                    );
                  }}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
                >
                  <option value="">All movement types</option>
                  {movementTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {analytics?.movementsByType.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {analytics?.movementsByType.map((movement) => (
                  <StatusBadge key={movement.type} tone="neutral">
                    {movement.type.replaceAll("_", " ")} · {movement.count}
                  </StatusBadge>
                ))}
              </div>
            ) : null}
            {!movementData?.data.length ? (
              <div className="mt-4">
                <EmptyState
                  title="No movement history"
                  description="No inventory movements were returned for this warehouse."
                />
              </div>
            ) : (
              <>
                <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--border)]">
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                        <tr>
                          {[
                            "Date",
                            "Item",
                            "Type",
                            "Quantity",
                            "Balance",
                            "Note",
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
                        {movementData.data.map((movement) => (
                          <tr
                            key={movement.id}
                            className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                          >
                            <td className="whitespace-nowrap px-4 py-4 text-[var(--muted-foreground)]">
                              {formatDate(movement.createdAt)}
                            </td>
                            <td className="px-4 py-4">
                              <span className="font-medium">
                                {movement.InventoryItem?.name ?? "Unknown item"}
                              </span>
                              <span className="ml-2 text-[var(--muted-foreground)]">
                                {movement.InventoryItem?.code ?? ""}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              {movement.type.replaceAll("_", " ")}
                            </td>
                            <td className="px-4 py-4">
                              {formatNumber(movement.quantity)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-4">
                              {formatNumber(movement.beforeQuantity)} →{" "}
                              {formatNumber(movement.afterQuantity)}
                            </td>
                            <td className="px-4 py-4 text-[var(--muted-foreground)]">
                              {movement.note ?? "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-col gap-3 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      {movementData.pagination.total} movements · Page{" "}
                      {movementData.pagination.page} of{" "}
                      {Math.max(movementData.pagination.totalPages, 1)}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={
                          movementPage <= 1 || movementsQuery.isFetching
                        }
                        onClick={() => setMovementPage((page) => page - 1)}
                        className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={
                          movementPage >= movementData.pagination.totalPages ||
                          movementsQuery.isFetching
                        }
                        onClick={() => setMovementPage((page) => page + 1)}
                        className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Stock balances
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Quantities are grouped by item; different units are not summed
              together.
            </p>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setStockPage(1);
              setStockSearch(stockSearchDraft.trim());
            }}
            className="flex gap-2"
          >
            <label className="sr-only" htmlFor="warehouse-stock-search">
              Search inventory items
            </label>
            <input
              id="warehouse-stock-search"
              value={stockSearchDraft}
              onChange={(event) => setStockSearchDraft(event.target.value)}
              maxLength={100}
              placeholder="Search item or code"
              className="h-10 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </button>
          </form>
        </div>
        {stocksQuery.isPending ? (
          <p className="mt-4 text-sm text-[var(--muted-foreground)]">
            Loading warehouse stock...
          </p>
        ) : stocksQuery.isError ? (
          <p role="alert" className="mt-4 text-sm text-[var(--danger)]">
            Unable to load the tenant-scoped warehouse stock.
          </p>
        ) : !stockData?.data.length ? (
          <div className="mt-4">
            <EmptyState
              title={stockSearch ? "No matching inventory items" : "No stock"}
              description={
                stockSearch
                  ? "No stock item matches this search."
                  : "No stock records are associated with this warehouse."
              }
            />
          </div>
        ) : (
          <>
            <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--border)]">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <tr>
                      {[
                        "Item",
                        "Code",
                        "Type",
                        "On hand",
                        "Unit",
                        "Updated",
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
                    {stockData.data.map((stock) => (
                      <tr
                        key={stock.inventoryItemId}
                        className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                      >
                        <td className="px-4 py-4">
                          <Link
                            href={`/app/inventory/${stock.inventoryItemId}`}
                            className="font-medium text-[var(--primary)] hover:underline"
                          >
                            {stock.name}
                          </Link>
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {stock.code}
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {stock.type}
                        </td>
                        <td className="px-4 py-4 font-semibold">
                          {formatNumber(stock.quantity)}
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {stock.unit ?? "—"}
                        </td>
                        <td className="px-4 py-4 text-[var(--muted-foreground)]">
                          {formatDate(stock.updatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {stockData.pagination.total} items · Page{" "}
                  {stockData.pagination.page} of{" "}
                  {Math.max(stockData.pagination.totalPages, 1)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={stockPage <= 1 || stocksQuery.isFetching}
                    onClick={() => setStockPage((page) => page - 1)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      stockPage >= stockData.pagination.totalPages ||
                      stocksQuery.isFetching
                    }
                    onClick={() => setStockPage((page) => page + 1)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
