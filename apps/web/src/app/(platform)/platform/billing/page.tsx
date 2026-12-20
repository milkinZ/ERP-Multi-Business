"use client"
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { DateRangePicker } from "@/components/ui/date-picker";
import { useToast } from "@/providers/toast-provider";

import React, { useState } from "react"
import Link from "next/link"
import { useMutation, useQuery } from "@tanstack/react-query"

import { EmptyState, PageHeader, SectionHeader, StatusBadge, UnavailableState } from "@/components/data-display/states"
import { ApiError, saveBlob } from "@/lib/api/client"
import { hasPermission } from "@/lib/permissions"
import { downloadPlatformInvoices, getPlatformBillingAggregate, getPlatformInvoices, type PlatformInvoice } from "@/features/platform/api/queries"
import { useAuthStore } from "@/stores/auth.store"

function statusTone(status: string) {
	if (status === "PAID") return "success" as const
	if (status === "FAILED") return "danger" as const
	if (status === "PENDING") return "warning" as const
	return "neutral" as const
}

function formatDate(value?: string | null) {
	return value ? new Date(value).toLocaleString() : "-"
}

function InvoiceRow({ invoice }: { invoice: PlatformInvoice }) {
	return (
		<article className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-4 lg:grid lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-center">
			<div className="min-w-0">
				<Link href={`/platform/billing/${encodeURIComponent(invoice.id)}`} className="font-medium text-[var(--foreground)] hover:text-[var(--primary)]">{invoice.invoiceNumber}</Link>
				<p className="mt-1 break-all text-xs text-[var(--muted-foreground)]">{invoice.id}</p>
			</div>
			<div>
				<p className="text-sm text-[var(--foreground)]">{invoice.tenant.name}</p>
				<p className="mt-1 break-all text-xs text-[var(--muted-foreground)]">{invoice.tenantId}</p>
			</div>
			<div>
				<p className="text-sm font-medium text-[var(--foreground)]">{invoice.currency} {invoice.amountCents.toLocaleString("en-US")}</p>
				<p className="mt-1 text-xs text-[var(--muted-foreground)]">Created {formatDate(invoice.createdAt)}</p>
			</div>
			<StatusBadge tone={statusTone(invoice.status)}>{invoice.status}</StatusBadge>
		</article>
	)
}

export default function PlatformBillingPage() {
	const token = useAuthStore((state) => state.accessToken)
	const session = useAuthStore((state) => state.session)
	const { toast } = useToast()
	const canRead = hasPermission(session, "super-admin.read")
	const [page, setPage] = useState(1)
	const [filters, setFilters] = useState({ from: "", to: "", status: "", tenantId: "", subscriptionId: "" })
	const query = useQuery({
		queryKey: ["platform-billing-invoices", page, filters],
		queryFn: () => getPlatformInvoices(token as string, { ...filters, page }),
		enabled: Boolean(token && canRead),
	})
	const aggregateQuery = useQuery({
		queryKey: ["platform-billing-aggregate"],
		queryFn: () => getPlatformBillingAggregate(token as string),
		enabled: Boolean(token && canRead),
		staleTime: 30_000,
	})
	const exportMutation = useMutation({
		mutationFn: () => downloadPlatformInvoices(token as string, filters),
		retry: 0,
		onSuccess: (blob) => {
			saveBlob(blob, "platform-invoices.csv")
			toast({
				title: "Invoice export ready",
				description: "The filtered CSV has been downloaded.",
				variant: "success",
			})
		},
	})

	if (!canRead) return <UnavailableState title="Billing access is restricted" description="Your platform session does not include the super-admin read permission." />
	if (!token) return <UnavailableState title="Platform authentication is required" description="Sign in with an authorized platform operator session to view invoices." />

	return (
		<>
			<PageHeader eyebrow="Platform console / financial records" title="Billing" description="Cross-tenant invoice records and audited, filtered CSV exports." actions={<StatusBadge tone="info">Read only</StatusBadge>} />
			{aggregateQuery.data ? (
				<Card className="mb-5 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4">
					<SectionHeader eyebrow="Billing summary" title="Invoice totals by status and currency" />
					<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{aggregateQuery.data.invoices.byStatusAndCurrency.map((item) => (
							<div key={`${item.status}-${item.currency}`} className="rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-3">
								<p className="text-xs text-[var(--muted-foreground)]">{item.status} · {item.currency}</p>
								<p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{item.count.toLocaleString("en-US")} invoices</p>
								<p className="mt-1 text-xs text-[var(--muted-foreground)]">{item.amountCents.toLocaleString("en-US")} cents</p>
							</div>
						))}
					</div>
				</Card>
			) : aggregateQuery.isError ? <p role="status" className="mb-5 text-sm text-[var(--muted-foreground)]">Billing summary is currently unavailable.</p> : null}
			<Card className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4">
				<DateRangePicker
					startId="platform-invoices-from"
					endId="platform-invoices-to"
					startLabel="From"
					endLabel="To"
					startValue={filters.from}
					endValue={filters.to}
					onStartValueChange={(from) => setFilters((current) => ({ ...current, from }))}
					onEndValueChange={(to) => setFilters((current) => ({ ...current, to }))}
					className="min-w-64 flex-1"
				/>
				<label className="text-xs font-semibold text-[var(--muted-foreground)]">Status<Select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} className="mt-1 block rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm text-[var(--foreground)]"><option value="">All statuses</option>{["PENDING", "PAID", "FAILED", "CANCELLED", "REFUNDED"].map((status) => <option key={status}>{status}</option>)}</Select></label>
				<label className="text-xs font-semibold text-[var(--muted-foreground)]">Tenant ID<Input value={filters.tenantId} onChange={(event) => setFilters((current) => ({ ...current, tenantId: event.target.value }))} className="mt-1 block w-52 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm text-[var(--foreground)]" /></label>
				<label className="text-xs font-semibold text-[var(--muted-foreground)]">Subscription ID<Input value={filters.subscriptionId} onChange={(event) => setFilters((current) => ({ ...current, subscriptionId: event.target.value }))} className="mt-1 block w-52 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm text-[var(--foreground)]" /></label>
				<Button type="button" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate()} className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] disabled:opacity-50">{exportMutation.isPending ? "Preparing CSV..." : "Export CSV"}</Button>
				{exportMutation.isError ? <p role="alert" className="text-sm text-[var(--danger)]">{exportMutation.error instanceof ApiError ? exportMutation.error.message : "Invoice export failed."}</p> : null}
			</Card>
			{query.isPending ? <div className="h-56 animate-pulse rounded-xl bg-[var(--muted)]" /> : query.isError ? (
				<UnavailableState title="Unable to load invoices" description={query.error instanceof ApiError && query.error.status === 403 ? "This platform session is not authorized to read invoices." : "The platform invoice API could not be reached."} />
			) : !query.data?.data.length ? <EmptyState title="No invoices found" description="The platform API returned no invoices for the selected filters." /> : (
				<Card className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 ">
					<SectionHeader eyebrow="Invoice directory" title="Tenant invoices" />
					<div className="mt-4 space-y-3">{query.data.data.map((invoice) => <InvoiceRow key={invoice.id} invoice={invoice} />)}</div>
					<div className="mt-5 flex items-center justify-between">
						<p className="text-xs text-[var(--muted-foreground)]">{query.data.pagination.total.toLocaleString("en-US")} invoices</p>
						<Pagination page={page} pageCount={Math.max(query.data.pagination.totalPages, 1)} onPageChange={setPage} />
					</div>
				</Card>
			)}
		</>
	)
}
