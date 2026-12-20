"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  TableActionButton,
  TableActionLink,
} from "@/components/data-display/table-actions";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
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
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  EmptyState,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import { WarehouseForm } from "@/features/erp/warehouses/components/warehouse-form";
import { getAllOutlets, outletKeys } from "@/features/erp/outlets/api/queries";
import {
  getWarehouses,
  removeWarehouse,
  updateWarehouse,
  warehouseKeys,
  type Warehouse,
} from "@/features/erp/warehouses/api/queries";
import { useAuthStore } from "@/stores/auth.store";

export function WarehouseWorkspace() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "warehouse.read");
  const canCreate = hasPermission(session, "warehouse.create");
  const canUpdate = hasPermission(session, "warehouse.update");
  const canDelete = hasPermission(session, "warehouse.delete");
  const canReadOutlets = hasPermission(session, "outlet.read");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [lifecycleMessage, setLifecycleMessage] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const query = useQuery({
    queryKey: tenantId
      ? warehouseKeys.all(tenantId)
      : ["warehouses", "unauthenticated"],
    queryFn: () => getWarehouses(token as string),
    enabled: Boolean(token && tenantId && canRead),
    staleTime: 60_000,
  });
  const outletsQuery = useQuery({
    queryKey: tenantId
      ? outletKeys.list(tenantId, {
        page: 1,
        limit: 100,
        status: "ALL",
        sortBy: "name",
        sortOrder: "asc",
      })
      : ["outlets", "unauthenticated", "warehouse-list"],
    queryFn: () => getAllOutlets(token as string, { status: "ALL" }),
    enabled: Boolean(token && tenantId && canRead && canReadOutlets),
    staleTime: 60_000,
  });
  const removeMutation = useMutation({
    mutationFn: (warehouse: Warehouse) => {
      if (!token) throw new Error("Authentication required");
      return removeWarehouse(token, warehouse.id);
    },
    retry: 0,
    onSuccess: async (result) => {
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: warehouseKeys.all(tenantId),
        });
      setLifecycleMessage(
        result.deleted
          ? "Warehouse deleted because it has no operational history."
          : "Warehouse deactivated to preserve its operational history.",
      );
    },
    onError: (cause) => {
      setLifecycleMessage(
        cause instanceof Error ? cause.message : "Unable to remove warehouse",
      );
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({
      warehouse,
      isActive,
    }: {
      warehouse: Warehouse;
      isActive: boolean;
    }) => {
      if (!token) throw new Error("Authentication required");
      return updateWarehouse(token, warehouse.id, { isActive });
    },
    retry: 0,
    onSuccess: async () => {
      if (tenantId)
        await queryClient.invalidateQueries({
          queryKey: warehouseKeys.all(tenantId),
        });
      setLifecycleMessage("Warehouse status updated.");
    },
    onError: (cause) => {
      setLifecycleMessage(
        cause instanceof Error
          ? cause.message
          : "Unable to update warehouse status",
      );
    },
  });
  const allWarehouses = query.data ?? [];
  const outletNames = new Map(
    (outletsQuery.data ?? []).map((outlet) => [outlet.id, outlet.name]),
  );
  const normalizedSearch = search.trim().toLowerCase();
  const filteredWarehouses = allWarehouses.filter((warehouse) => {
    const matchesSearch =
      !normalizedSearch ||
      warehouse.name.toLowerCase().includes(normalizedSearch) ||
      warehouse.code.toLowerCase().includes(normalizedSearch) ||
      (warehouse.outletId ?? "").toLowerCase().includes(normalizedSearch) ||
      (outletNames.get(warehouse.outletId ?? "") ?? "")
        .toLowerCase()
        .includes(normalizedSearch);
    const matchesStatus =
      status === "ALL" ||
      (status === "ACTIVE" ? warehouse.isActive : !warehouse.isActive);
    return matchesSearch && matchesStatus;
  });
  const pageCount = Math.max(1, Math.ceil(filteredWarehouses.length / limit));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  if (!canRead)
    return (
      <UnavailableState
        title="Warehouse access is restricted"
        description="Your current tenant session does not include the warehouse.read permission."
      />
    );
  if (query.isPending)
    return (
      <Card as="div" className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
        <div className="mt-3 h-12 animate-pulse rounded-xl bg-[var(--muted)]" />
      </Card>
    );
  if (query.isError) {
    const message =
      query.error instanceof ApiError && query.error.status === 403
        ? "Your session is not authorized to view warehouses."
        : "The Warehouses API could not be reached. No warehouse records are shown.";
    return (
      <UnavailableState
        title="Unable to load warehouses"
        description={message}
      />
    );
  }

  const warehouses = filteredWarehouses.slice((page - 1) * limit, page * limit);
  const statusLabel =
    status === "ACTIVE"
      ? "Active"
      : status === "INACTIVE"
        ? "Inactive"
        : "All statuses";

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Warehouse master data
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Manage tenant warehouse locations and operational availability.
          </p>
        </div>
        {canCreate ? (
          <Button
            type="button"
            onClick={() => {
              setIsCreateOpen((open) => !open);
            }}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {isCreateOpen ? "Close form" : "New warehouse"}
          </Button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </Card>

      {isCreateOpen && canCreate ? (
        <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
          <SectionHeader
            eyebrow="Master data action"
            title="Create warehouse"
          />
          <WarehouseForm
            onSaved={(warehouseId) => {
              setIsCreateOpen(false);
              void queryClient.invalidateQueries({
                queryKey: warehouseKeys.all(tenantId ?? ""),
              });
              void queryClient.invalidateQueries({
                queryKey: warehouseKeys.detail(tenantId ?? "", warehouseId),
              });
              router.push(`/app/warehouses/${warehouseId}`);
            }}
          />
        </Card>
      ) : null}

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Warehouse catalog
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Search and manage warehouse locations available to this tenant.
            </p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(searchInput.trim());
              setPage(1);
            }}
          >
            <label className="sr-only" htmlFor="warehouse-search">
              Search warehouses
            </label>
            <Input
              id="warehouse-search"
              value={searchInput}
              maxLength={100}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search warehouse, code, or outlet"
              className="h-10 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
            />
            <Button
              type="submit"
              className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </Button>
          </form>
        </div>
        <div className="mt-3 grid gap-3 grid-cols-2">
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Status
            <Select
              aria-label="Warehouse status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as "ACTIVE" | "INACTIVE" | "ALL");
                setPage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Rows per page
            <Select
              aria-label="Rows per page"
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));
                setPage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              {[5, 10, 20, 50].map((rows) => (
                <option key={rows} value={rows}>
                  {rows}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {lifecycleMessage ? (
          <p
            role="status"
            className="mt-3 text-sm text-[var(--muted-foreground)]"
          >
            {lifecycleMessage}
          </p>
        ) : null}
        {!warehouses.length ? (
          <div className="mt-4">
            <EmptyState
              title={search ? "No matching warehouses" : "No warehouses found"}
              description={
                search
                  ? `No ${statusLabel.toLowerCase()} warehouses match your search.`
                  : `No ${statusLabel.toLowerCase()} warehouses are available.`
              }
            />
          </div>
        ) : (
          <>
            <section className="mt-4 hidden overflow-hidden rounded-2xl border border-border md:block">
              <div className="overflow-x-auto">
                <Table className="min-w-full text-left text-sm">
                  <TableHeader className="bg-[var(--muted)] text-[var(--muted-foreground)]">
                    <TableRow>
                      {[
                        "Warehouse",
                        "Code",
                        "Outlet",
                        "Status",
                        "Created",
                        "Actions",
                      ].map((heading) => (
                        <TableHead
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.16em]"
                        >
                          {heading}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {warehouses.map((warehouse) => (
                      <TableRow
                        key={warehouse.id}
                        className="border-t border-border transition-colors hover:bg-[var(--muted)]/50"
                      >
                        <TableCell className="px-4 py-4">
                          <Link
                            href={`/app/warehouses/${warehouse.id}`}
                            className="font-semibold text-foreground hover:underline"
                          >
                            {warehouse.name}
                          </Link>
                          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                            {warehouse.id}
                          </p>
                        </TableCell>
                        <TableCell className="px-4 py-4 text-muted-foreground">
                          {warehouse.code}
                        </TableCell>
                        <TableCell className="px-4 py-4">
                          {warehouse.outletId ? (
                            <Link
                              href={`/app/outlets/${warehouse.outletId}`}
                              className="cursor-pointer hover:underline"
                            >
                              {outletsQuery.isError
                                ? warehouse.outletId
                                : (outletNames.get(warehouse.outletId) ??
                                  (outletsQuery.isPending
                                    ? "Loading outlet..."
                                    : warehouse.outletId))}
                            </Link>
                          ) : (
                            <p className="text-muted-foreground">Tenant-wide</p>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-4">
                          <StatusBadge
                            tone={warehouse.isActive ? "success" : "neutral"}
                          >
                            {warehouse.isActive ? "Active" : "Inactive"}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-4 py-4 text-muted-foreground">
                          {new Date(warehouse.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="px-4 py-4">
                          <div className="flex flex-wrap gap-3">
                            {canUpdate ? (
                              <>
                                <TableActionLink
                                  href={`/app/warehouses/${warehouse.id}/edit`}
                                >
                                  Edit
                                </TableActionLink>
                                <TableActionButton
                                  type="button"
                                  disabled={statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      warehouse,
                                      isActive: !warehouse.isActive,
                                    })
                                  }
                                  className="text-destructive"
                                >
                                  {warehouse.isActive
                                    ? "Deactivate"
                                    : "Reactivate"}
                                </TableActionButton>
                              </>
                            ) : null}
                            {canDelete ? (
                              <TableActionButton
                                type="button"
                                disabled={removeMutation.isPending}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Remove ${warehouse.name}? It will be deleted if unused or deactivated if it has operational history.`,
                                    )
                                  ) {
                                    setLifecycleMessage(null);
                                    removeMutation.mutate(warehouse);
                                  }
                                }}
                                className="text-destructive"
                              >
                                Remove
                              </TableActionButton>
                            ) : null}
                            {!canUpdate && !canDelete ? (
                              <span className="text-muted-foreground">-</span>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {warehouses.map((warehouse) => (
                <article
                  key={warehouse.id}
                  className="rounded-2xl hover:border-primary focus:border-2 border border-[var(--border)] bg-[var(--panel)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">
                        {warehouse.name}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                        Code: {warehouse.code}
                      </p>
                    </div>
                    <StatusBadge
                      tone={warehouse.isActive ? "success" : "neutral"}
                    >
                      {warehouse.isActive ? "Active" : "Inactive"}
                    </StatusBadge>
                  </div>
                  <p className="mt-3 text-xs text-[var(--muted-foreground)]">
                    {warehouse.outletId
                      ? `Outlet: ${warehouse.outletId}`
                      : "Tenant-wide"}{" "}
                    · Created{" "}
                    {new Date(warehouse.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-3 border-t border-border pt-3 flex flex-wrap gap-3">
                    {canUpdate ? (
                      <>
                        <TableActionLink
                          href={`/app/warehouses/${warehouse.id}/edit`}
                        >
                          Edit
                        </TableActionLink>
                        <TableActionButton
                          type="button"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              warehouse,
                              isActive: !warehouse.isActive,
                            })
                          }
                          className="text-destructive"
                        >
                          {warehouse.isActive ? "Deactivate" : "Reactivate"}
                        </TableActionButton>
                      </>
                    ) : null}
                    {canDelete ? (
                      <TableActionButton
                        type="button"
                        disabled={removeMutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remove ${warehouse.name}? It will be deleted if unused or deactivated if it has operational history.`,
                            )
                          ) {
                            setLifecycleMessage(null);
                            removeMutation.mutate(warehouse);
                          }
                        }}
                        className="text-destructive"
                      >
                        Remove
                      </TableActionButton>
                    ) : null}
                    <TableActionLink
                      href={`/app/warehouses/${warehouse.id}`}
                      className="ml-auto"
                    >
                      View details
                    </TableActionLink>
                  </div>
                </article>
              ))}
            </section>
            <div className="flex flex-col gap-3 px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>{filteredWarehouses.length} warehouses</span>
              <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
            </div>
          </>
        )}
      </Card>

      {/* <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <SectionHeader eyebrow="Contract note" title="Inventory boundary" />
        <p className="text-sm text-[var(--muted-foreground)]">
          Warehouses with stock, movement, purchase-order, or transfer history
          are deactivated rather than deleted. Inactive warehouses remain
          available for historical review but cannot receive new manual stock
          movements, Purchase Orders, or transfers.
        </p>
      </section> */}
    </div>
  );
}
