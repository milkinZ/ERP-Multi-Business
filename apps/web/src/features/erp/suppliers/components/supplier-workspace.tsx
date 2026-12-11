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
  getSupplierPage,
  deleteSupplier,
  updateSupplier,
  supplierKeys,
} from "@/features/erp/suppliers/api/queries";
import { SupplierForm } from "@/features/erp/suppliers/components/supplier-form";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

export function SupplierWorkspace() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "supplier.read");
  const canCreate = hasPermission(session, "supplier.create");
  const canUpdate = hasPermission(session, "supplier.update");
  const canDelete = hasPermission(session, "supplier.delete");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverNotice, setServerNotice] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(20);
  const [activeFilter, setActiveFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [sortBy, setSortBy] = useState<"createdAt" | "name">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const listQuery = {
    page,
    limit,
    search: search.trim() || undefined,
    isActive: activeFilter === "all" ? undefined : activeFilter === "active",
    sortBy,
    sortOrder,
  };

  const query = useQuery({
    queryKey: tenantId
      ? supplierKeys.list(tenantId, listQuery)
      : ["suppliers", "unauthenticated"],
    queryFn: () => getSupplierPage(token as string, listQuery),
    enabled: Boolean(token && tenantId && canRead),
    staleTime: 60_000,
  });

  const deleteMutation = useMutation({
    mutationFn: (supplierId: string) => {
      if (!token) throw new Error("Authentication required");
      return deleteSupplier(token, supplierId);
    },
    retry: 0,
    onSuccess: async (result, supplierId) => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: supplierKeys.all(tenantId),
        });
        if (!result.deactivated) {
          await queryClient.removeQueries({
            queryKey: supplierKeys.detail(tenantId, supplierId),
          });
        }
      }
      setServerError(null);
      setServerNotice(
        result.deactivated
          ? "Supplier has Purchase Order history and was deactivated. Historical records are preserved."
          : "Unused supplier was deleted.",
      );
    },
    onError: (cause) => {
      if (
        cause instanceof ApiError &&
        (cause.status === 400 || cause.status === 409)
      ) {
        setServerError(
          "This supplier could not be deleted. It may be referenced by a Purchase Order.",
        );
        return;
      }
      setServerError(
        cause instanceof Error ? cause.message : "Unable to delete supplier",
      );
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({
      supplierId,
      isActive,
    }: {
      supplierId: string;
      isActive: boolean;
    }) => {
      if (!token) throw new Error("Authentication required");
      return updateSupplier(token, supplierId, { isActive });
    },
    retry: 0,
    onSuccess: async () => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: supplierKeys.all(tenantId),
        });
      }
      setServerError(null);
      setServerNotice("Supplier status updated.");
    },
    onError: (cause) => {
      setServerError(
        cause instanceof Error
          ? cause.message
          : "Unable to update supplier status",
      );
    },
  });

  if (!canRead)
    return (
      <UnavailableState
        title="Supplier access is restricted"
        description="Your current tenant session does not include the supplier.read permission."
      />
    );
  if (query.isPending)
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  if (query.isError)
    return (
      <UnavailableState
        title="Unable to load suppliers"
        description={
          query.error instanceof ApiError && query.error.status === 403
            ? "Your session is not authorized to view suppliers."
            : "The Suppliers API could not be reached. No placeholder records are shown."
        }
      />
    );

  const suppliers = query.data?.data ?? [];
  const pagination = query.data?.pagination;
  const confirmDelete = (supplierId: string, supplierName: string) => {
    if (
      window.confirm(
        `Remove supplier ${supplierName}? If Purchase Orders reference it, the supplier will be deactivated and history preserved; otherwise it will be deleted.`,
      )
    )
      deleteMutation.mutate(supplierId);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Supplier master data
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Manage tenant supplier records and account availability.
          </p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => {
              setIsCreateOpen((open) => !open);
              setServerError(null);
            }}
            className="inline-flex items-center justify-center rounded-xl bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {isCreateOpen ? "Close form" : "New supplier"}
          </button>
        ) : (
          <StatusBadge tone="neutral">Read only</StatusBadge>
        )}
      </section>
      {serverError ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </p>
      ) : null}
      {serverNotice ? (
        <p
          role="status"
          className="rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]"
        >
          {serverNotice}
        </p>
      ) : null}
      {isCreateOpen && canCreate ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <SectionHeader eyebrow="Master data action" title="Create supplier" />
          <SupplierForm
            onSaved={(supplierId) => {
              setIsCreateOpen(false);
              router.push(`/app/suppliers/${supplierId}`);
            }}
          />
        </section>
      ) : null}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
              Supplier catalog
            </p>
            <p className="mt-2 text-sm text-[var(--muted-foreground)]">
              Search and manage suppliers available to this tenant.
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
            <label className="sr-only" htmlFor="supplier-search">
              Search suppliers
            </label>
            <input
              id="supplier-search"
              value={searchInput}
              maxLength={100}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, contact, tax number, or email"
              className="h-10 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm sm:w-64"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-primary-foreground"
            >
              Search
            </button>
          </form>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Status
            <select
              aria-label="Supplier status"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(event.target.value as typeof activeFilter);
                setPage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Sort by
            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value as typeof sortBy);
                setPage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              <option value="createdAt">Created date</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Order
            <select
              value={sortOrder}
              onChange={(event) => {
                setSortOrder(event.target.value as typeof sortOrder);
                setPage(1);
              }}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)]"
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </label>
          <label className="text-xs font-medium text-[var(--muted-foreground)]">
            Rows per page
            <select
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
            </select>
          </label>
        </div>
        {serverError ? (
          <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
            {serverError}
          </p>
        ) : null}
        {serverNotice ? (
          <p
            role="status"
            className="mt-3 text-sm text-[var(--muted-foreground)]"
          >
            {serverNotice}
          </p>
        ) : null}
        {!suppliers.length ? (
          <div className="mt-4">
            <EmptyState
              title={
                search || activeFilter !== "all"
                  ? "No matching suppliers"
                  : "No suppliers found"
              }
              description={
                search || activeFilter !== "all"
                  ? "Try changing the search or status filter."
                  : "No suppliers are available for this tenant."
              }
            />
          </div>
        ) : (
          <>
            <section className="mt-4 hidden overflow-hidden rounded-xl border border-border bg-card md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      {[
                        "Supplier",
                        "Phone",
                        "Email",
                        "Address",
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
                    {suppliers.map((supplier) => (
                      <tr
                        key={supplier.id}
                        className="border-t border-border transition-colors hover:bg-muted/50"
                      >
                        <td className="px-4 py-4">
                          <Link
                            href={`/app/suppliers/${supplier.id}`}
                            className="font-semibold text-foreground hover:text-primary"
                          >
                            {supplier.name}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {supplier.id}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {supplier.phone ?? "-"}
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {supplier.email ?? "-"}
                        </td>
                        <td className="max-w-64 truncate px-4 py-4 text-muted-foreground">
                          {supplier.address ?? "-"}
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge
                            tone={supplier.isActive ? "success" : "neutral"}
                          >
                            {supplier.isActive ? "Active" : "Inactive"}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground">
                          {new Date(supplier.createdAt).toLocaleDateString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <div className="flex flex-nowrap items-center gap-3">
                            {canUpdate ? (
                              <>
                                <Link
                                  href={`/app/suppliers/${supplier.id}/edit`}
                                  className="text-xs font-semibold text-primary hover:underline"
                                >
                                  Edit
                                </Link>
                                <button
                                  type="button"
                                  disabled={statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      supplierId: supplier.id,
                                      isActive: !supplier.isActive,
                                    })
                                  }
                                  className="text-xs hover:cursor-pointer font-semibold text-destructive hover:underline disabled:opacity-60"
                                >
                                  {supplier.isActive
                                    ? "Deactivate"
                                    : "Reactivate"}
                                </button>
                              </>
                            ) : null}
                            {canDelete ? (
                              <button
                                type="button"
                                onClick={() =>
                                  confirmDelete(supplier.id, supplier.name)
                                }
                                disabled={deleteMutation.isPending}
                                className="text-xs hover:cursor-pointer font-semibold text-destructive hover:underline"
                              >
                                Remove
                              </button>
                            ) : null}
                            {!canUpdate && !canDelete ? (
                              <span className="text-muted-foreground">-</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="mt-4 space-y-3 md:hidden">
              {suppliers.map((supplier) => (
                <article
                  key={supplier.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 hover:border-primary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">
                        {supplier.name}
                      </p>
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                        {supplier.email ?? supplier.phone ?? supplier.id}
                      </p>
                    </div>
                    <StatusBadge
                      tone={supplier.isActive ? "success" : "neutral"}
                    >
                      {supplier.isActive ? "Active" : "Inactive"}
                    </StatusBadge>
                  </div>
                  <p className="mt-3 text-xs text-[var(--muted-foreground)]">
                    Contact: {supplier.contactPerson ?? "-"} · Created{" "}
                    {new Date(supplier.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-3">
                    {canUpdate ? (
                      <>
                        <Link
                          href={`/app/suppliers/${supplier.id}/edit`}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              supplierId: supplier.id,
                              isActive: !supplier.isActive,
                            })
                          }
                          className="text-xs hover:cursor-pointer font-semibold text-destructive hover:underline disabled:opacity-60"
                        >
                          {supplier.isActive ? "Deactivate" : "Reactivate"}
                        </button>
                      </>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() =>
                          confirmDelete(supplier.id, supplier.name)
                        }
                        disabled={deleteMutation.isPending}
                        className="text-xs hover:cursor-pointer font-semibold text-destructive hover:underline"
                      >
                        Remove
                      </button>
                    ) : null}
                    <Link
                      href={`/app/suppliers/${supplier.id}`}
                      className="ml-auto text-xs font-semibold hover:underline"
                    >
                      View details
                    </Link>
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
        {pagination ? (
          <div className="flex flex-col gap-3 px-4 py-3 text-sm text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between">
            <span>
              {pagination.total} supplier{pagination.total === 1 ? "" : "s"} ·
              Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage((value) => value - 1)}
                className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages || query.isFetching}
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
