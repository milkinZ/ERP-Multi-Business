"use client"
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  DescriptionList,
} from "@/components/data-display/patterns";
import { PageHeader, SectionHeader, StatusBadge } from "@/components/data-display/states"
import {
  activatePlatformTenant,
  deactivatePlatformTenant,
  getPlatformTenant,
  restorePlatformTenant,
  suspendPlatformTenant,
} from "@/features/platform/api/queries"
import { useAuthStore } from "@/stores/auth.store"

function tenantStateLabel(deletedAt?: string | null) {
  return deletedAt ? "Deactivated" : "Active"
}

export default function TenantDetailPage() {
  const { tenantId } = useParams<{ tenantId: string }>()
  const queryClient = useQueryClient()
  const token = useAuthStore((state) => state.accessToken)
  const [latestAction, setLatestAction] = useState<{ action: string; status: string } | null>(null)

  const query = useQuery({
    queryKey: ["platform-tenant", tenantId],
    queryFn: () => getPlatformTenant(token as string, tenantId),
    enabled: Boolean(token && tenantId),
  })

  const tenant = query.data
  const canMutate = Boolean(token && tenantId)

  const tenantDetailCards = useMemo(
    () => [
      { label: "Business type", value: tenant?.businessType ?? "Unavailable" },
      { label: "Contact email", value: tenant?.contactEmail ?? "Unavailable" },
      { label: "Contact phone", value: tenant?.contactPhone ?? "Unavailable" },
      { label: "Created", value: tenant ? new Date(tenant.createdAt).toLocaleString() : "-" },
      { label: "Updated", value: tenant ? new Date(tenant.updatedAt).toLocaleString() : "-" },
      { label: "Deleted", value: tenant?.deletedAt ? new Date(tenant.deletedAt).toLocaleString() : "Not deactivated" },
    ],
    [tenant],
  )

  const lifecycleMutation = useMutation({
    mutationFn: async (action: "activate" | "suspend" | "deactivate" | "restore") => {
      if (!token || !tenantId) throw new Error("Authentication required")

      switch (action) {
        case "activate":
          return activatePlatformTenant(token, tenantId)
        case "suspend":
          return suspendPlatformTenant(token, tenantId)
        case "deactivate":
          return deactivatePlatformTenant(token, tenantId)
        case "restore":
          return restorePlatformTenant(token, tenantId)
        default:
          throw new Error("Unsupported lifecycle action")
      }
    },
    retry: 0,
    onSuccess: async (result, action) => {
      setLatestAction({ action, status: result.status })
      await queryClient.invalidateQueries({ queryKey: ["platform-tenant", tenantId] })
      await queryClient.invalidateQueries({ queryKey: ["platform-tenants"] })
      await queryClient.invalidateQueries({ queryKey: ["platform-tenants-dashboard"] })
    },
  })

  if (!token) {
    return (
      <Card as="div" className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--muted-foreground)]">
        Platform authentication is required to view tenant details.
      </Card>
    )
  }

  if (query.isPending) {
    return <div className="h-56 animate-pulse rounded-xl bg-[var(--muted)]" />
  }

  if (query.isError) {
    return (
      <Card as="div" className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--muted-foreground)]">
        This tenant could not be loaded from the platform API.
      </Card>
    )
  }

  if (!tenant) {
    return <Card as="div" className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--muted-foreground)]">Tenant not found.</Card>
  }

  return (
    <>
      <PageHeader
        eyebrow="Platform console / tenancy"
        title={tenant.name}
        description="Backend-authoritative tenant details and the supported lifecycle actions exposed by the super-admin API."
        actions={<StatusBadge tone={tenant.deletedAt ? "neutral" : "success"}>{tenantStateLabel(tenant.deletedAt)}</StatusBadge>}
      />

      {latestAction ? (
        <p className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--foreground)]">
          Latest lifecycle action: <strong>{latestAction.action.toUpperCase()}</strong> → {latestAction.status}
        </p>
      ) : null}

      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5">
        <SectionHeader eyebrow="Tenant profile" title="Tenant details" />
        <DescriptionList
          items={tenantDetailCards.map((item) => ({
            id: item.label,
            label: item.label,
            value: item.value,
          }))}
          columns={3}
          className="mt-5"
        />
      </Card>

      <Card className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 ">
        <SectionHeader eyebrow="Lifecycle" title="Platform actions" />
        <div className="mt-4 flex flex-wrap gap-2">
          {!tenant.deletedAt ? (
            <>
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canMutate || lifecycleMutation.isPending}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground)] hover:bg-[var(--panel-alt)] disabled:opacity-50"
                  >
                    Suspend
                  </Button>
                }
                title="Suspend this tenant?"
                description="The tenant will be suspended according to the platform lifecycle policy."
                confirmLabel="Suspend tenant"
                pendingLabel="Suspending..."
                disabled={!canMutate}
                onConfirm={async () => {
                  await lifecycleMutation.mutateAsync("suspend")
                }}
              />
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canMutate || lifecycleMutation.isPending}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground)] hover:bg-[var(--panel-alt)] disabled:opacity-50"
                  >
                    Deactivate
                  </Button>
                }
                title="Deactivate this tenant?"
                description="This removes the tenant from active use. You can restore it later."
                confirmLabel="Deactivate tenant"
                pendingLabel="Deactivating..."
                disabled={!canMutate}
                onConfirm={async () => {
                  await lifecycleMutation.mutateAsync("deactivate")
                }}
              />
            </>
          ) : (
            <>
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canMutate || lifecycleMutation.isPending}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground)] hover:bg-[var(--panel-alt)] disabled:opacity-50"
                  >
                    Activate
                  </Button>
                }
                title="Activate this tenant?"
                description="The tenant will be marked active again."
                confirmLabel="Activate tenant"
                pendingLabel="Activating..."
                disabled={!canMutate}
                onConfirm={async () => {
                  await lifecycleMutation.mutateAsync("activate")
                }}
              />
              <ConfirmDialog
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canMutate || lifecycleMutation.isPending}
                    className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--foreground)] hover:bg-[var(--panel-alt)] disabled:opacity-50"
                  >
                    Restore
                  </Button>
                }
                title="Restore this tenant?"
                description="The deleted tenant record will be restored."
                confirmLabel="Restore tenant"
                pendingLabel="Restoring..."
                disabled={!canMutate}
                onConfirm={async () => {
                  await lifecycleMutation.mutateAsync("restore")
                }}
              />
            </>
          )}
        </div>
        <p className="mt-4 text-sm text-[var(--muted-foreground)]">
          On this API surface, the tenant lifecycle is represented by the tenant record’s deletedAt value and the service response status returned by the action itself.
        </p>
      </Card>

      <div className="mt-6">
        <Link href="/platform/tenants" className="inline-flex text-sm font-semibold text-[var(--primary)] hover:underline">
          Back to tenants
        </Link>
      </div>
    </>
  )
}
