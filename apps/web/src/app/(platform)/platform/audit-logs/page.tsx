"use client"
import {
  Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React, { useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import { EmptyState, PageHeader, SectionHeader, StatusBadge, UnavailableState } from "@/components/data-display/states"
import { ApiError } from "@/lib/api/client"
import { hasPermission } from "@/lib/permissions"
import { getPlatformAuditLogs, platformAuditKeys } from "@/features/platform/api/queries"
import { useAuthStore } from "@/stores/auth.store"

function formatDate(value: string) {
  return new Date(value).toLocaleString()
}

export default function PlatformAuditLogsPage() {
  const token = useAuthStore((state) => state.accessToken)
  const session = useAuthStore((state) => state.session)
  const canRead = hasPermission(session, "super-admin.read")
  const [page, setPage] = useState(1)
  const [action, setAction] = useState("")
  const [resourceType, setResourceType] = useState("")
  const params = { page, limit: 20, action: action || undefined, resourceType: resourceType || undefined }
  const query = useQuery({
    queryKey: platformAuditKeys.list(params),
    queryFn: () => getPlatformAuditLogs(token as string, params),
    enabled: Boolean(token && canRead),
  })

  if (!canRead) return <UnavailableState title="Audit access is restricted" description="Your platform session does not include the super-admin read permission." />
  if (!token) return <UnavailableState title="Platform authentication is required" description="Sign in with an authorized platform operator session to view platform audit records." />

  return (
    <>
      <PageHeader eyebrow="Platform console / governance" title="Audit logs" description="Backend-recorded platform administrator actions. Tenant ERP audit records remain outside this view." actions={<StatusBadge tone="info">Platform scope</StatusBadge>} />
      <Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 ">
        <SectionHeader eyebrow="Server-side filters" title="Platform activity" />
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]"><label className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">Action<Input value={action} onChange={(event) => { setAction(event.target.value); setPage(1) }} placeholder="super-admin.tenant.suspended" className="mt-2 block w-full rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm font-normal normal-case tracking-normal text-[var(--foreground)]" /></label><label className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">Resource type<Input value={resourceType} onChange={(event) => { setResourceType(event.target.value); setPage(1) }} placeholder="TENANT" className="mt-2 block w-full rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm font-normal normal-case tracking-normal text-[var(--foreground)]" /></label><Button type="button" onClick={() => { setAction(""); setResourceType(""); setPage(1) }} className="self-end rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--panel-alt)]">Clear</Button></div>
      </Card>
      <div className="mt-6">{query.isPending ? <div className="h-64 animate-pulse rounded-xl bg-[var(--muted)]" /> : query.isError ? <UnavailableState title="Audit records unavailable" description={query.error instanceof ApiError && query.error.status === 403 ? "This platform session is not authorized to read audit records." : "The platform audit API could not be reached."} /> : !query.data?.data.length ? <EmptyState title="No platform audit records" description="The backend returned no records for the current filters." /> : <Card className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)]"><div className="overflow-x-auto"><Table className="min-w-full text-left text-sm"><TableHeader><TableRow className="border-b border-[var(--border)] text-xs uppercase tracking-[0.16em] text-[var(--muted-foreground)]"><TableHead className="px-4 py-3">Timestamp</TableHead><TableHead className="px-4 py-3">Action</TableHead><TableHead className="px-4 py-3">Resource</TableHead><TableHead className="px-4 py-3">Actor</TableHead><TableHead className="px-4 py-3">Outcome</TableHead></TableRow></TableHeader><TableBody>{query.data.data.map((record) => <TableRow key={record.id} className="border-b border-[var(--border)] last:border-0"><TableCell className="px-4 py-4 text-[var(--muted-foreground)]">{formatDate(record.createdAt)}</TableCell><TableCell className="px-4 py-4"><Link href={`/platform/audit-logs/${encodeURIComponent(record.id)}`} className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)]">{record.action}</Link></TableCell><TableCell className="px-4 py-4 text-[var(--foreground)]">{record.resourceType} / {record.resourceId}</TableCell><TableCell className="px-4 py-4 text-[var(--muted-foreground)]">{record.actorUserId}</TableCell><TableCell className="px-4 py-4"><StatusBadge tone={record.outcome === "SUCCESS" ? "success" : "danger"}>{record.outcome}</StatusBadge></TableCell></TableRow>)}</TableBody></Table></div><div className="space-y-3 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)]"><span>{query.data.pagination.total} records</span><Pagination page={page} pageCount={Math.max(query.data.pagination.totalPages, 1)} onPageChange={setPage} disabled={query.isFetching} /></div></Card>}</div>
    </>
  )
}