"use client";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  TableActionButton,
  TableActionLink,
} from "@/components/data-display/table-actions";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
  getAllInventoryItems,
  deactivateInventoryItem,
  getInventoryHistory,
  getInventoryItems,
  inventoryKeys,
  type InventoryHistoryQuery,
  type InventoryItemQuery,
  type InventoryItem,
  type InventoryMovementType,
} from "@/features/erp/inventory/api/queries";
import { InventoryItemForm } from "@/features/erp/inventory/components/inventory-item-form";
import { InventoryMovementReversalAction } from "@/features/erp/inventory/components/inventory-movement-reversal-action";
import { InventoryMutationForm } from "@/features/erp/inventory/components/inventory-mutation-form";
import {
  getWarehouses,
  warehouseKeys,
} from "@/features/erp/warehouses/api/queries";
import type { Warehouse } from "@/features/erp/warehouses/api/queries";

function statusTone(item: InventoryItem) {
  return item.isActive ? "success" : "neutral";
}

const inventoryItemTypes: InventoryItem["type"][] = [
  "PRODUCT",
  "INGREDIENT",
  "MATERIAL",
  "ASSET",
  "SUPPLY",
  "SERVICE",
];

const inventoryMovementTypes: InventoryMovementType[] = [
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

function WarehouseFilter({
  warehouses,
  value,
  onChange,
  isPending,
  isError,
}: {
  warehouses: Warehouse[];
  value: string;
  onChange: (value: string) => void;
  isPending: boolean;
  isError: boolean;
}) {
  const { t } = usePreferences();

  return (
    <label className="block min-w-0 text-xs font-medium text-muted-foreground">
      {t("Warehouse")}
      <Select
        value={value}
        disabled={isPending || isError}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
      >
        <option value="">All warehouses</option>
        {warehouses.map((warehouse) => (
          <option key={warehouse.id} value={warehouse.id}>
            {warehouse.name} ({warehouse.code})
          </option>
        ))}
      </Select>
      {isError ? (
        <span className="mt-1 block text-xs text-destructive">
          {t("Warehouse filters are unavailable.")}
        </span>
      ) : null}
    </label>
  );
}

export type InventoryWorkspaceView = "items" | "activity";

export function InventoryWorkspace({
  view = "items",
}: {
  view?: InventoryWorkspaceView;
}) {
  const { locale, t } = usePreferences();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "inventory.read");
  const canAdjust = hasPermission(session, "inventory.adjust");
  const canReadWarehouses = hasPermission(session, "warehouse.read");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isOperationOpen, setIsOperationOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(20);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDeleteItemId, setPendingDeleteItemId] = useState<string | null>(
    null,
  );
  const queryClient = useQueryClient();
  const [itemPage, setItemPage] = useState(1);
  const [itemSearchDraft, setItemSearchDraft] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [itemStatus, setItemStatus] =
    useState<NonNullable<InventoryItemQuery["status"]>>("ALL");
  const [itemType, setItemType] = useState<InventoryItem["type"] | "">("");
  const [itemWarehouseId, setItemWarehouseId] = useState("");
  const [itemLimit, setItemLimit] = useState(20);
  const [itemSortBy, setItemSortBy] =
    useState<NonNullable<InventoryItemQuery["sortBy"]>>("createdAt");
  const [itemSortOrder, setItemSortOrder] =
    useState<NonNullable<InventoryItemQuery["sortOrder"]>>("desc");
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearchDraft, setHistorySearchDraft] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [historyType, setHistoryType] = useState<InventoryMovementType | "">(
    "",
  );
  const [historyWarehouseId, setHistoryWarehouseId] = useState("");
  const [historySortBy, setHistorySortBy] =
    useState<NonNullable<InventoryHistoryQuery["sortBy"]>>("createdAt");
  const [historySortOrder, setHistorySortOrder] =
    useState<NonNullable<InventoryHistoryQuery["sortOrder"]>>("desc");
  const itemQuery: InventoryItemQuery = {
    page: itemPage,
    limit: itemLimit,
    ...(itemSearch ? { search: itemSearch } : {}),
    status: itemStatus,
    ...(itemType ? { type: itemType } : {}),
    ...(itemWarehouseId ? { warehouseId: itemWarehouseId } : {}),
    sortBy: itemSortBy,
    sortOrder: itemSortOrder,
  };
  const historyQueryParams: InventoryHistoryQuery = {
    page: historyPage,
    limit: historyLimit,
    ...(historySearch ? { search: historySearch } : {}),
    ...(historyType ? { type: historyType } : {}),
    ...(historyWarehouseId ? { warehouseId: historyWarehouseId } : {}),
    sortBy: historySortBy,
    sortOrder: historySortOrder,
  };

  const itemsQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.list(tenantId, itemQuery)
      : ["inventory", "unauthenticated"],
    queryFn: () => getInventoryItems(token as string, itemQuery),
    enabled: Boolean(token && tenantId && canRead && view === "items"),
    placeholderData: (previousData) => previousData,
    staleTime: 15_000,
  });
  const deleteItemMutation = useMutation({
    mutationFn: (inventoryItemId: string) => {
      if (!token) throw new Error("Authentication required");
      return deactivateInventoryItem(token, inventoryItemId);
    },
    retry: 0,
    onSuccess: async () => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: inventoryKeys.list(tenantId),
        });
        await queryClient.invalidateQueries({
          queryKey: inventoryKeys.all(tenantId),
        });
      }
      setPendingDeleteItemId(null);
      setActionError(null);
      setActionMessage(
        t("Inventory item deactivated; stock and historical records are retained."),
      );
    },
    onError: (cause) => {
      setActionError(
        cause instanceof Error
          ? cause.message
          : t("Unable to deactivate inventory item."),
      );
    },
  });

  const allItemsQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.all(tenantId)
      : ["inventory", "unauthenticated", "all"],
    queryFn: () => getAllInventoryItems(token as string),
    enabled: Boolean(
      token && tenantId && canRead && canAdjust && view === "activity",
    ),
    staleTime: 15_000,
  });

  const historyQuery = useQuery({
    queryKey: tenantId
      ? inventoryKeys.history(tenantId, historyQueryParams)
      : ["inventory-history", "unauthenticated"],
    queryFn: () => getInventoryHistory(token as string, historyQueryParams),
    enabled: Boolean(token && tenantId && canRead && view === "activity"),
    placeholderData: (previousData) => previousData,
    staleTime: 15_000,
  });

  const warehousesQuery = useQuery({
    queryKey: tenantId
      ? warehouseKeys.all(tenantId)
      : ["warehouses", "unauthenticated"],
    queryFn: () => getWarehouses(token as string),
    enabled: Boolean(
      token &&
      tenantId &&
      canRead &&
      canReadWarehouses &&
      (view === "items" || view === "activity"),
    ),
    staleTime: 60_000,
  });
  const itemPageCount = Math.max(
    1,
    itemsQuery.data?.pagination.totalPages ?? 1,
  );

  useEffect(() => {
    if (itemPage > itemPageCount) setItemPage(itemPageCount);
  }, [itemPage, itemPageCount]);

  if (!canRead) {
    return (
      <UnavailableState
        title="Inventory access is restricted"
        description="Your current tenant session does not include the inventory.read permission."
      />
    );
  }

  if (
    (view === "items" && itemsQuery.isPending) ||
    (view === "activity" && historyQuery.isPending)
  ) {
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl bg-[var(--muted)]" />
        <div className="h-64 animate-pulse rounded-xl bg-[var(--muted)]" />
      </div>
    );
  }

  if (
    (view === "items" && itemsQuery.isError) ||
    (view === "activity" && historyQuery.isError)
  ) {
    const error = view === "items" ? itemsQuery.error : historyQuery.error;
    const message =
      error instanceof ApiError && error.status === 403
        ? "Your session is not authorized to view inventory records."
        : "The Inventory API could not be reached. No stock data is shown.";

    return (
      <UnavailableState
        title="Unable to load inventory"
        description={message}
        onRetry={
          error instanceof ApiError && error.status === 403
            ? undefined
            : () =>
                void (view === "items"
                  ? itemsQuery.refetch()
                  : historyQuery.refetch())
        }
        isRetrying={
          view === "items"
            ? itemsQuery.isRefetching
            : historyQuery.isRefetching
        }
      />
    );
  }
  const items = itemsQuery.data?.data ?? [];
  const movements = historyQuery.data?.data ?? [];
  const itemPagination = itemsQuery.data?.pagination;
  const historyPagination = historyQuery.data?.pagination;
  const warehouses = warehousesQuery.data ?? [];
  const renderItemActions = (item: InventoryItem) =>
    pendingDeleteItemId === item.id ? (
      <div className="space-y-2">
        <p className="text-xs text-[var(--muted-foreground)]">
          {t("Archive {name}? Historical stock and movement records will be retained.", {
            name: item.name,
          })}
        </p>
        <div className="flex gap-2">
          <TableActionButton
            type="button"
            disabled={deleteItemMutation.isPending}
            onClick={() => deleteItemMutation.mutate(item.id)}
            className="text-destructive"
          >
            {deleteItemMutation.isPending ? "Archiving..." : "Confirm"}
          </TableActionButton>
          <TableActionButton
            type="button"
            disabled={deleteItemMutation.isPending}
            onClick={() => setPendingDeleteItemId(null)}
            className="text-[var(--foreground)]"
          >
            Cancel
          </TableActionButton>
        </div>
      </div>
    ) : (
      <div className="flex flex-wrap gap-3">
        {canAdjust && item.isActive ? (
          <TableActionLink
            href={`/app/inventory/${item.id}/edit`}
          >
            Edit
          </TableActionLink>
        ) : null}
        {canAdjust && item.isActive ? (
          <TableActionButton
            type="button"
            onClick={() => {
              setPendingDeleteItemId(item.id);
              setActionError(null);
              setActionMessage(null);
            }}
            className="text-[var(--danger)]"
          >
            Archive
          </TableActionButton>
        ) : null}
      </div>
    );

  return (
    <div className="space-y-6">
      {view === "activity" ? (
        <>
          <Card as="div" className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {t("Stock controls")}
              </p>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                {t("Add stock, record an adjustment, or record waste. Corrections are appended to the ledger.")}
              </p>
            </div>
            {canAdjust ? (
              <Button
                type="button"
                onClick={() => setIsOperationOpen((open) => !open)}
                aria-expanded={isOperationOpen}
                aria-controls="stock-operation-form"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
              >
                {isOperationOpen ? "Close form" : "New stock operation"}
              </Button>
            ) : (
              <StatusBadge tone="neutral">Read only</StatusBadge>
            )}
          </Card>
          {isOperationOpen ? (
            <Card
              id="stock-operation-form"
              className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
            >
              <SectionHeader
                eyebrow="Inventory mutation"
                title="Record stock operation"
              />
              <p className="mb-5 text-sm text-[var(--muted-foreground)]">
                {t("Sales and consumption movements remain backend-generated through order fulfillment.")}
              </p>
              {allItemsQuery.isPending ? (
                <p className="text-sm text-[var(--muted-foreground)]">
                  {t("Loading inventory items...")}
                </p>
              ) : allItemsQuery.isError ? (
                <UnavailableState
                  title="Unable to load items for stock operations"
                  description="The complete inventory item list could not be loaded. No items are available for selection."
                />
              ) : (
                <InventoryMutationForm
                  items={allItemsQuery.data}
                  onSaved={() => {
                    setIsOperationOpen(false);
                    setActionMessage(t("Stock operation recorded."));
                  }}
                />
              )}
            </Card>
          ) : null}
          {actionMessage ? (
            <p role="status" className="text-sm text-[var(--muted-foreground)]">
              {actionMessage}
            </p>
          ) : null}
        </>
      ) : null}

      {view === "items" ? (
        <>
          <Card className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {t("Inventory workspace")}
              </p>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                {t("Manage the tenant inventory catalog and stock readiness.")}
              </p>
            </div>
            {canAdjust ? (
              <Button
                type="button"
                onClick={() => {
                  setIsCreateOpen((open) => !open);
                  setActionMessage(null);
                  setActionError(null);
                }}
                aria-expanded={isCreateOpen}
                aria-controls="inventory-item-create"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:w-auto"
              >
                {isCreateOpen ? "Close form" : "New inventory item"}
              </Button>
            ) : (
              <StatusBadge tone="neutral">Read only</StatusBadge>
            )}
          </Card>
          {isCreateOpen && canAdjust && tenantId ? (
            <InventoryItemForm
              onSaved={() => {
                setIsCreateOpen(false);
                setActionMessage("Inventory item created.");
              }}
            />
          ) : null}
          <Card
            id="inventory-items"
            className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
                  {t("Inventory catalog")}
                </p>
                <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                  {t("Search, review, and manage inventory items in this tenant.")}
                </p>
              </div>
              <form
                className="flex w-full gap-2 sm:w-auto"
                onSubmit={(event) => {
                  event.preventDefault();
                  setItemPage(1);
                  setItemSearch(itemSearchDraft.trim());
                }}
              >
                <label className="sr-only" htmlFor="inventory-search">
                  {t("Search inventory")}
                </label>
                <Input
                  id="inventory-search"
                  value={itemSearchDraft}
                  onChange={(event) => setItemSearchDraft(event.target.value)}
                  maxLength={100}
                  placeholder="Search item or code"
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
            {actionMessage ? (
              <p
                role="status"
                className="mt-3 text-sm text-[var(--muted-foreground)]"
              >
                {actionMessage}
              </p>
            ) : null}
            {actionError ? (
              <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
                {t(actionError)}
              </p>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              <label className="block min-w-0 text-xs font-medium text-muted-foreground">
                {t("Status")}
                <Select
                  aria-label="Inventory item status"
                  value={itemStatus}
                  onChange={(event) => {
                    setItemPage(1);
                    setItemStatus(
                      (["ACTIVE", "INACTIVE", "ALL"] as const).find(
                        (status) => status === event.target.value,
                      ) ?? "ACTIVE",
                    );
                  }}
                  className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
                >
                  <option value="ALL">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Archived</option>
                </Select>
              </label>
              <label className="block min-w-0 text-xs font-medium text-muted-foreground">
                {t("Type")}
                <Select
                  aria-label="Inventory item type"
                  value={itemType}
                  onChange={(event) => {
                    setItemPage(1);
                    setItemType(
                      inventoryItemTypes.find(
                        (type) => type === event.target.value,
                      ) ?? "",
                    );
                  }}
                  className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
                >
                  <option value="">All types</option>
                  {inventoryItemTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </label>
              {canReadWarehouses ? (
                <WarehouseFilter
                  warehouses={warehouses}
                  value={itemWarehouseId}
                  onChange={(value) => {
                    setItemPage(1);
                    setItemWarehouseId(value);
                  }}
                  isPending={warehousesQuery.isPending}
                  isError={warehousesQuery.isError}
                />
              ) : null}
              <label className="block min-w-0 text-xs font-medium text-muted-foreground">
                {t("Sort by")}
                <Select
                  aria-label="Sort inventory by"
                  value={itemSortBy}
                  onChange={(event) => {
                    setItemPage(1);
                    setItemSortBy(
                      (["createdAt", "name", "code"] as const).find(
                        (sortBy) => sortBy === event.target.value,
                      ) ?? "createdAt",
                    );
                  }}
                  className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
                >
                  <option value="createdAt">Created date</option>
                  <option value="name">Name</option>
                  <option value="code">Code</option>
                </Select>
              </label>
              <label className="block min-w-0 text-xs font-medium text-muted-foreground">
                {t("Sort order")}
                <Select
                  aria-label="Inventory sort order"
                  value={itemSortOrder}
                  onChange={(event) => {
                    setItemPage(1);
                    setItemSortOrder(
                      event.target.value === "asc" ? "asc" : "desc",
                    );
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
                  aria-label="Inventory rows per page"
                  value={itemLimit}
                  onChange={(event) => {
                    setItemPage(1);
                    setItemLimit(Number(event.target.value));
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

            {!items.length ? (
              <div className="mt-4">
                <EmptyState
                  title={
                    itemPagination?.total
                      ? "No items on this page"
                      : "No inventory items found"
                  }
                  description={
                    itemSearch ||
                      itemType ||
                      itemWarehouseId ||
                    itemStatus !== "ALL"
                    ? "No inventory items match the selected filters."
                    : canAdjust
                      ? "Add an inventory item to start tracking stock and movements."
                      : "Inventory items added to this tenant will appear here."
                  }
                  action={
                    itemSearch ||
                    itemType ||
                    itemWarehouseId ||
                    itemStatus !== "ALL" ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setItemPage(1);
                        setItemSearchDraft("");
                        setItemSearch("");
                        setItemType("");
                        setItemWarehouseId("");
                        setItemStatus("ALL");
                      }}
                    >
                      Clear filters
                    </Button>
                    ) : null
                  }
                />
              </div>
            ) : (
              <>
                <section className="mt-4 hidden overflow-hidden rounded-2xl border border-[var(--border)] md:block">
                  <div className="overflow-x-auto">
                    <Table className="min-w-full text-left text-sm">
                      <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                        <TableRow>
                          {[
                            "Inventory item",
                            "Code",
                            "Type",
                            "Unit",
                            "Status",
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
                        {items.map((item) => (
                          <TableRow
                            key={item.id}
                            className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                          >
                            <TableCell className="px-4 py-4">
                              <Link
                                href={`/app/inventory/${item.id}`}
                                className="font-semibold text-foreground hover:underline"
                              >
                                {item.name}
                              </Link>
                              {item.description ? (
                                <p className="mt-1 max-w-sm truncate text-xs text-[var(--muted-foreground)]">
                                  {item.description}
                                </p>
                              ) : null}
                            </TableCell>
                            <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                              {item.code}
                            </TableCell>
                            <TableCell className="px-4 py-4 font-medium text-[var(--foreground)]">
                              {t(item.type)}
                            </TableCell>
                            <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                              {item.unit ?? "—"}
                            </TableCell>
                            <TableCell className="px-4 py-4">
                              <StatusBadge tone={statusTone(item)}>
                                {item.isActive ? "Active" : "Archived"}
                              </StatusBadge>
                            </TableCell>
                            <TableCell className="px-4 py-4">
                              {renderItemActions(item)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </section>
                <section className="mt-4 space-y-3 md:hidden">
                  {items.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors hover:border-[var(--primary)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--foreground)]">
                            {item.name}
                          </p>
                          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                            {t("Code: {code}", { code: item.code })}
                          </p>
                        </div>
                        <StatusBadge tone={statusTone(item)}>
                          {item.isActive ? "Active" : "Archived"}
                        </StatusBadge>
                      </div>
                      {item.description ? (
                        <p className="mt-3 line-clamp-2 text-xs text-[var(--muted-foreground)]">
                          {item.description}
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--muted-foreground)]">
                        <span>
                          {t("Type: {type}", { type: t(item.type) })}
                        </span>
                        <span>
                          {t("Unit: {unit}", { unit: item.unit ?? "—" })}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap border-t border-border pt-3">
                        {renderItemActions(item)}
                        <TableActionLink
                          href={`/app/inventory/${item.id}`}
                          className="ml-auto"
                        >
                          View details
                        </TableActionLink>
                      </div>
                    </article>
                  ))}
                </section>
              </>
            )}
            <div className="mt-4 flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
              <span>
                {t("Total inventory items: {count}", {
                  count: itemPagination?.total ?? 0,
                })}
              </span>
              <Pagination
                page={itemPage}
                pageCount={itemPageCount}
                onPageChange={setItemPage}
                disabled={itemsQuery.isFetching}
              />
            </div>
          </Card>
        </>
      ) : null}

      {view === "activity" ? (
        <Card
          id="inventory-activity"
          className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
                {t("Movement History")}
              </p>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                {t("Review inventory movements in the append-only ledger.")}
              </p>
            </div>
            <form
              className="flex w-full gap-2 sm:w-auto"
              onSubmit={(event) => {
                event.preventDefault();
                setHistoryPage(1);
                setHistorySearch(historySearchDraft.trim());
              }}
            >
              <label className="sr-only" htmlFor="inventory-history-search">
                {t("Search movement history")}
              </label>
              <Input
                id="inventory-history-search"
                value={historySearchDraft}
                onChange={(event) => setHistorySearchDraft(event.target.value)}
                maxLength={100}
                placeholder="Search item, code, or note"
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
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            <label className="block min-w-0 text-xs font-medium text-muted-foreground">
              {t("Movement type")}
              <Select
                aria-label="Movement type"
                value={historyType}
                onChange={(event) => {
                  setHistoryPage(1);
                  setHistoryType(
                    inventoryMovementTypes.find(
                      (type) => type === event.target.value,
                    ) ?? "",
                  );
                }}
                className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
              >
                <option value="">All movement types</option>
                {inventoryMovementTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </label>
            {canReadWarehouses ? (
              <WarehouseFilter
                warehouses={warehouses}
                value={historyWarehouseId}
                onChange={(value) => {
                  setHistoryPage(1);
                  setHistoryWarehouseId(value);
                }}
                isPending={warehousesQuery.isPending}
                isError={warehousesQuery.isError}
              />
            ) : null}
            <label className="block min-w-0 text-xs font-medium text-muted-foreground">
              {t("Sort by")}
              <Select
                aria-label="Sort movement history by"
                value={historySortBy}
                onChange={(event) => {
                  setHistoryPage(1);
                  setHistorySortBy(
                    (["createdAt", "quantity", "type"] as const).find(
                      (sortBy) => sortBy === event.target.value,
                    ) ?? "createdAt",
                  );
                }}
                className="mt-1 block h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-base text-foreground sm:h-10 sm:text-sm"
              >
                <option value="createdAt">Created date</option>
                <option value="quantity">Quantity</option>
                <option value="type">Movement type</option>
              </Select>
            </label>
            <label className="block min-w-0 text-xs font-medium text-muted-foreground">
              {t("Sort order")}
              <Select
                aria-label="Inventory history sort order"
                value={historySortOrder}
                onChange={(event) => {
                  setHistoryPage(1);
                  setHistorySortOrder(
                    event.target.value === "asc" ? "asc" : "desc",
                  );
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
                aria-label="Movement history rows per page"
                value={historyLimit}
                onChange={(event) => {
                  setHistoryPage(1);
                  setHistoryLimit(Number(event.target.value));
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
          {!movements.length ? (
            <div className="mt-4">
              <EmptyState
                title={
                  historyPagination?.total
                    ? "No movements on this page"
                    : "No movement history found"
                }
                description={
                  historySearch || historyType || historyWarehouseId
                    ? "No movements match the selected search and filters."
                    : canAdjust
                      ? "Record a stock operation to start building this history."
                      : "Movements appear here after stock is received, adjusted, or consumed by sales orders."
                }
                action={
                  historySearch || historyType || historyWarehouseId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setHistoryPage(1);
                        setHistorySearchDraft("");
                        setHistorySearch("");
                        setHistoryType("");
                        setHistoryWarehouseId("");
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : null
                }
              />
            </div>
          ) : (
            <>
              <section className="mt-4 hidden overflow-hidden rounded-2xl border border-[var(--border)] md:block">
                <div className="overflow-x-auto">
                  <Table className="min-w-full text-left text-sm">
                    <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                      <TableRow>
                        {[
                          "Operation",
                          "Inventory item",
                          "Warehouse",
                          "Quantity",
                          "Recorded",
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
                      {movements.map((movement) => (
                        <TableRow
                          key={movement.id}
                          className="border-t border-[var(--border)] transition-colors hover:bg-[var(--muted)]/50"
                        >
                          <TableCell className="px-4 py-4">
                            <StatusBadge
                              tone={
                                movement.referenceType === "MANUAL_REVERSAL"
                                  ? "info"
                                  : movement.type === "WASTE"
                                    ? "danger"
                                    : "neutral"
                              }
                            >
                              {t(movement.type)}
                            </StatusBadge>
                            {movement.referenceType === "MANUAL_REVERSAL" ? (
                              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                                {t("Reversal entry")}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            <Link
                              href={`/app/inventory/movements/${movement.id}`}
                              className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)]"
                            >
                              {movement.InventoryItem?.name ??
                                movement.inventoryItemId}
                            </Link>
                            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                              {movement.InventoryItem?.code ?? t("No code")}
                            </p>
                          </TableCell>
                          <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                            {movement.Warehouse?.name ??
                              movement.warehouseId ??
                              t("No warehouse")}
                          </TableCell>
                          <TableCell className="px-4 py-4 font-medium text-[var(--foreground)]">
                            {movement.quantity} {movement.unit ?? ""}
                          </TableCell>
                          <TableCell className="px-4 py-4 text-[var(--muted-foreground)]">
                            {new Date(movement.createdAt).toLocaleString(
                              getIntlLocale(locale),
                            )}
                          </TableCell>
                          <TableCell className="px-4 py-4">
                            <InventoryMovementReversalAction
                              movement={movement}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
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
                        {t(movement.type)}
                      </StatusBadge>
                      <span className="text-right text-xs text-[var(--muted-foreground)]">
                        {new Date(movement.createdAt).toLocaleString(
                          getIntlLocale(locale),
                        )}
                      </span>
                    </div>
                    <p className="mt-3 font-semibold text-[var(--foreground)]">
                      {movement.InventoryItem?.name ??
                        movement.inventoryItemId}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      {movement.InventoryItem?.code ?? t("No code")}
                    </p>
                    {movement.referenceType === "MANUAL_REVERSAL" ? (
                      <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                        {t("Reversal entry")}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)]">
                      <span>
                        {t("Warehouse: {warehouse}", {
                          warehouse:
                            movement.Warehouse?.name ??
                            movement.warehouseId ??
                            t("No warehouse"),
                        })}
                      </span>
                      <span className="font-medium text-[var(--foreground)]">
                        {t("Quantity: {quantity}", {
                          quantity: `${movement.quantity} ${movement.unit ?? ""}`,
                        })}
                      </span>
                    </div>
                    <div className="mt-3 border-t border-border pt-3">
                      <InventoryMovementReversalAction movement={movement} />
                      <Link
                        href={`/app/inventory/movements/${movement.id}`}
                        className="ml-auto text-xs font-semibold hover:underline"
                      >
                        {t("View details")}
                      </Link>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )}
          <div className="mt-4 flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
            <span>
              {t("Total inventory movements: {count}", {
                count: historyPagination?.total ?? 0,
              })}
            </span>
            <Pagination
              page={historyPage}
              pageCount={Math.max(historyPagination?.totalPages ?? 1, 1)}
              onPageChange={setHistoryPage}
              disabled={historyQuery.isFetching}
            />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
