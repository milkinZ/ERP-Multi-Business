"use client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";

import { PageHeader, UnavailableState } from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getSupplier,
  supplierKeys,
} from "@/features/erp/suppliers/api/queries";
import { SupplierForm } from "@/features/erp/suppliers/components/supplier-form";
import { useAuthStore } from "@/stores/auth.store";

export default function EditSupplierPage() {
  const { supplierId } = useParams<{ supplierId: string }>();
  const router = useRouter();
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const tenantId = session?.tenantId;
  const canRead = hasPermission(session, "supplier.read");
  const canUpdate = hasPermission(session, "supplier.update");
  const query = useQuery({
    queryKey: tenantId
      ? supplierKeys.detail(tenantId, supplierId)
      : ["suppliers", "unauthenticated", supplierId],
    queryFn: () => getSupplier(token as string, supplierId),
    enabled: Boolean(token && tenantId && canRead && supplierId),
    staleTime: 60_000,
  });

  if (!canUpdate) {
    return (
      <UnavailableState
        title="Supplier update access is restricted"
        description="Your current tenant session does not include the supplier.update permission."
      />
    );
  }
  if (!canRead) {
    return (
      <UnavailableState
        title="Supplier access is restricted"
        description="The supplier.read permission is required to load supplier details for editing."
      />
    );
  }
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
        <div className="h-56 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--panel)]" />
      </div>
    );
  }
  if (query.isError) {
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
  }
  if (!query.data) {
    return (
      <UnavailableState
        title="Supplier not found"
        description="The API returned no supplier record for this route."
      />
    );
  }

  const supplier = query.data;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant application / supplier / edit"
        title={`Edit ${supplier.name}`}
        description="Update supplier contact, tax, and availability details."
        actions={
          <Button
            type="button"
            onClick={() => router.back()}
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]"
          >
            Cancel
          </Button>
        }
      />
      <Card className="w-full rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 sm:p-6">
        <SupplierForm
          key={supplier.id}
          supplier={supplier}
          onSaved={(savedSupplierId) =>
            router.push(`/app/suppliers/${savedSupplierId}`)
          }
        />
      </Card>
    </div>
  );
}
