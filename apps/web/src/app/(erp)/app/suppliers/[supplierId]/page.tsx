"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import {
  deleteSupplier,
  getSupplier,
  getSupplierWorkspace,
  supplierKeys,
  updateSupplier,
} from "@/features/erp/suppliers/api/queries";
import { SupplierOffersWorkspace } from "@/features/erp/suppliers/components/supplier-offers-workspace";
import {
  getPurchaseOrders,
  purchaseOrderKeys,
} from "@/features/erp/purchase-orders/api/queries";
import { hasPermission } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth.store";

export default function SupplierDetailPage() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "supplier.read");
  const canUpdate = hasPermission(session, "supplier.update");
  const canDelete = hasPermission(session, "supplier.delete");
  const canReadPurchaseOrders = hasPermission(session, "purchase_order.read");
  const canReadInventory = hasPermission(session, "inventory.read");
  const [serverError, setServerError] = useState<string | null>(null);
  const [purchaseOrderPage, setPurchaseOrderPage] = useState(0);

  const query = useQuery({
    queryKey: tenantId
      ? supplierKeys.detail(tenantId, supplierId)
      : ["suppliers", "unauthenticated", supplierId],
    queryFn: () => getSupplier(token as string, supplierId),
    enabled: Boolean(token && tenantId && canRead && supplierId),
    staleTime: 60_000,
  });
  const purchaseOrdersQuery = useQuery({
    queryKey: tenantId
      ? purchaseOrderKeys.list(tenantId, {
          supplierId,
          skip: purchaseOrderPage * 10,
          take: 10,
        })
      : ["purchase-orders", "unauthenticated", supplierId],
    queryFn: () =>
      getPurchaseOrders(token as string, {
        supplierId,
        skip: purchaseOrderPage * 10,
        take: 10,
      }),
    enabled: Boolean(
      token && tenantId && canRead && canReadPurchaseOrders && supplierId,
    ),
    staleTime: 30_000,
  });
  const workspaceQuery = useQuery({
    queryKey: [...supplierKeys.detail(tenantId ?? "", supplierId), "workspace"],
    queryFn: () => getSupplierWorkspace(token as string, supplierId),
    enabled: Boolean(token && tenantId && canRead && supplierId),
    staleTime: 30_000,
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Authentication required");
      return deleteSupplier(token, supplierId);
    },
    retry: 0,
    onSuccess: async (result) => {
      if (tenantId) {
        await queryClient.invalidateQueries({
          queryKey: supplierKeys.all(tenantId),
        });
        if (result.deactivated) {
          await queryClient.invalidateQueries({
            queryKey: supplierKeys.detail(tenantId, supplierId),
          });
        } else {
          await queryClient.removeQueries({
            queryKey: supplierKeys.detail(tenantId, supplierId),
          });
        }
      }
      if (!result.deactivated) {
        router.push("/app/suppliers");
      }
    },
    onError: (cause) => {
      setServerError(
        cause instanceof ApiError &&
          (cause.status === 400 || cause.status === 409)
          ? "Supplier removal failed. Referenced supplier history is preserved; retry or refresh and contact an administrator if the problem continues."
          : cause instanceof Error
            ? cause.message
            : "Unable to delete supplier",
      );
    },
  });
  const statusMutation = useMutation({
    mutationFn: (isActive: boolean) => {
      if (!token) throw new Error("Authentication required");
      return updateSupplier(token, supplierId, { isActive });
    },
    retry: 0,
    onSuccess: async () => {
      setServerError(null);
      if (tenantId) {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: supplierKeys.all(tenantId),
          }),
          queryClient.invalidateQueries({
            queryKey: supplierKeys.detail(tenantId, supplierId),
          }),
        ]);
      }
    },
    onError: (cause) => {
      setServerError(
        cause instanceof Error
          ? cause.message
          : "Unable to update supplier status.",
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
      <div className="h-48 animate-pulse rounded-xl border border-border bg-card" />
    );
  if (query.isError)
    return (
      <UnavailableState
        title="Unable to load supplier"
        description={
          query.error instanceof ApiError &&
          (query.error.status === 400 || query.error.status === 404)
            ? "This supplier was not found in the current tenant."
            : "The Supplier detail API could not be reached."
        }
      />
    );
  if (!query.data)
    return (
      <UnavailableState
        title="Supplier not found"
        description="The API returned no supplier record for this tenant-scoped route."
      />
    );

  const supplier = query.data;
  const confirmDelete = () => {
    if (
      window.confirm(
        `Remove supplier ${supplier.name}? If Purchase Orders reference it, the supplier will be deactivated and history preserved; otherwise it will be deleted.`,
      )
    )
      deleteMutation.mutate();
  };

  return (
    <>
      <PageHeader
        eyebrow="Tenant application / master data"
        title={supplier.name}
        description="Supplier identity, purchasing activity, account balance, and inventory relationship."
        actions={
          <>
            <StatusBadge tone={supplier.isActive ? "success" : "neutral"}>
              {supplier.isActive ? "Active" : "Inactive"}
            </StatusBadge>
            {canUpdate ? (
              <Link
                href={`/app/suppliers/${supplier.id}/edit`}
                className="rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Edit supplier
              </Link>
            ) : null}
            {canUpdate ? (
              <button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate(!supplier.isActive)}
                className="rounded-xl hover:cursor-pointer border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                {supplier.isActive ? "Deactivate" : "Reactivate"}
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleteMutation.isPending}
                className="rounded-xl hover:cursor-pointer border border-[var(--danger)] px-4 py-2 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--muted)] disabled:opacity-50"
              >
                Remove supplier
              </button>
            ) : null}
            <Link
              href="/app/suppliers"
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Back to suppliers
            </Link>
          </>
        }
      />
      {deleteMutation.data?.deactivated ? (
        <p
          role="status"
          className="mb-6 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]"
        >
          Supplier was deactivated because Purchase Orders reference it.
          Historical Purchase Orders are preserved, and new Purchase Orders
          cannot use this supplier.
        </p>
      ) : null}
      {serverError ? (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </p>
      ) : null}
      <>
        <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
          <SectionHeader eyebrow="Master data" title="Supplier information" />
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Supplier ID
              </dt>
              <dd className="mt-1 break-all text-sm font-medium">
                {supplier.id}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Email
              </dt>
              <dd className="mt-1 break-words text-sm font-semibold">
                {supplier.email ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Phone
              </dt>
              <dd className="mt-1 text-sm font-semibold">
                {supplier.phone ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Contact person
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {supplier.contactPerson ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Tax number
              </dt>
              <dd className="mt-1 text-sm font-medium">
                {supplier.taxNumber ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Status
              </dt>
              <dd className="mt-1">
                <StatusBadge tone={supplier.isActive ? "success" : "neutral"}>
                  {supplier.isActive ? "Active" : "Inactive"}
                </StatusBadge>
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs font-medium text-[var(--muted-foreground)]">
                Address
              </dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm font-medium">
                {supplier.address ?? "-"}
              </dd>
            </div>
          </dl>
        </section>
        <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {workspaceQuery.isPending ? (
            <div className="h-28 animate-pulse rounded-2xl border border-border bg-card" />
          ) : workspaceQuery.isError ? (
            <div className="rounded-2xl border border-destructive/30 bg-card p-5 text-sm text-destructive md:col-span-2 xl:col-span-4">
              Unable to load supplier spend, balances, performance, and
              inventory.
            </div>
          ) : workspaceQuery.data ? (
            <>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Purchase spend
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {workspaceQuery.data.spend.purchaseOrderTotal}{" "}
                  {workspaceQuery.data.spend.currencyCode ?? ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Across non-cancelled Purchase Orders
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Outstanding balance
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {workspaceQuery.data.balances.outstandingBalance}{" "}
                  {workspaceQuery.data.balances.currencyCode ?? ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {workspaceQuery.data.balances.openInvoices} open ·{" "}
                  {workspaceQuery.data.balances.overdueInvoices} overdue
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Performance
                </p>
                <p className="mt-2 text-lg font-semibold">
                  {workspaceQuery.data.performance.completedOrders} of{" "}
                  {workspaceQuery.data.performance.totalOrders} completed
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {workspaceQuery.data.performance.openOrders} open ·{" "}
                  {workspaceQuery.data.performance.cancelledOrders} cancelled
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Receipt completion
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  {workspaceQuery.data.performance.receiptCompletionRate ===
                  null
                    ? "-"
                    : `${(workspaceQuery.data.performance.receiptCompletionRate * 100).toFixed(1)}%`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  On time:{" "}
                  {workspaceQuery.data.performance.onTimeDeliveryRate === null
                    ? "-"
                    : `${(workspaceQuery.data.performance.onTimeDeliveryRate * 100).toFixed(1)}%`}
                </p>
              </div>
            </>
          ) : null}
        </section>
        {workspaceQuery.data?.inventory.length ? (
          <section className="mt-6 rounded-xl border border-border bg-card p-5">
            <SectionHeader
              eyebrow="Supplier relationship"
              title="Ordered and stocked inventory"
            />
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    {["Item", "Ordered", "Received", "Stock", "Status"].map(
                      (heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                          {heading}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {workspaceQuery.data.inventory.map((item) => (
                    <tr
                      key={item.inventoryItemId}
                      className="border-t border-border"
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium">
                          {item.name ?? item.code ?? item.inventoryItemId}
                        </span>
                        {item.code ? (
                          <p className="text-xs text-muted-foreground">
                            {item.code}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {item.orderedQuantity} {item.unit ?? ""}
                      </td>
                      <td className="px-4 py-3">
                        {item.receivedQuantity} {item.unit ?? ""}
                      </td>
                      <td className="px-4 py-3">
                        {item.stockQuantity} {item.unit ?? ""}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={item.isActive ? "success" : "neutral"}
                        >
                          {item.isActive ? "Active" : "Inactive"}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
        <SupplierOffersWorkspace
          supplier={supplier}
          canReadInventory={canReadInventory}
          canUpdateSupplier={canUpdate}
        />
        <section className="mt-6 rounded-xl border border-border bg-card p-5">
          <SectionHeader
            eyebrow="Purchase Order relationship"
            title="Purchase Order history"
          />
          {!canReadPurchaseOrders ? (
            <p className="text-sm text-muted-foreground">
              Purchase Order history requires the purchase_order.read
              permission.
            </p>
          ) : purchaseOrdersQuery.isPending ? (
            <p className="text-sm text-muted-foreground">
              Loading supplier Purchase Orders...
            </p>
          ) : purchaseOrdersQuery.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Unable to load Purchase Orders for this supplier.
            </p>
          ) : !purchaseOrdersQuery.data?.data.length ? (
            <p className="text-sm text-muted-foreground">
              No Purchase Orders were found for this supplier.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      {[
                        "PO number",
                        "Status",
                        "Created",
                        "Total",
                        "Action",
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseOrdersQuery.data.data.map((purchaseOrder) => (
                      <tr
                        key={purchaseOrder.id}
                        className="border-t border-border"
                      >
                        <td className="px-4 py-3 font-medium">
                          {purchaseOrder.poNumber}
                        </td>
                        <td className="px-4 py-3">{purchaseOrder.status}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {new Date(
                            purchaseOrder.createdAt,
                          ).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3">
                          {purchaseOrder.totalAmount}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/app/purchase-orders/${encodeURIComponent(purchaseOrder.id)}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">
                  {purchaseOrdersQuery.data.pagination.total} Purchase Orders ·
                  Page {purchaseOrderPage + 1} of{" "}
                  {purchaseOrdersQuery.data.pagination.pages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={
                      purchaseOrderPage <= 0 || purchaseOrdersQuery.isFetching
                    }
                    onClick={() => setPurchaseOrderPage((page) => page - 1)}
                    className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      (purchaseOrderPage + 1) * 10 >=
                        purchaseOrdersQuery.data.pagination.total ||
                      purchaseOrdersQuery.isFetching
                    }
                    onClick={() => setPurchaseOrderPage((page) => page + 1)}
                    className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            Purchase Order totals and supplier account balances are sourced from
            tenant-scoped Purchase Orders and supplier finance records.
          </p>
        </section>
      </>
    </>
  );
}
