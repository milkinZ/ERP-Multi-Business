"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { MetricCard, PageHeader, SectionHeader, StatusBadge, UnavailableState } from "@/components/data-display/states"
import { getAnalyticsSummary, getTopProducts, analyticsKeys } from "@/features/erp/analytics/api/queries"
import { getDashboardDateRange, getLocalDateInputValue } from "@/features/erp/analytics/date-range"
import type { DashboardPeriod } from "@/features/erp/analytics/date-range"
import { getTenantSettings, tenantSettingsKeys } from "@/features/erp/settings/api/queries"
import { hasPermission } from "@/lib/permissions"
import { usePreferences } from "@/providers/preferences-provider"
import { useAuthStore } from "@/stores/auth.store"

function formatCurrency(value: number, currencyCode: string | null, locale: string) {
  const options: Intl.NumberFormatOptions = currencyCode && /^[A-Z]{3}$/.test(currencyCode)
    ? { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }
    : { maximumFractionDigits: 0 }

  return new Intl.NumberFormat(locale, options).format(value)
}

function supportsCurrencyCode(currencyCode: string | null, locale: string) {
  if (!currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) return false
  try {
    new Intl.NumberFormat(locale, { style: "currency", currency: currencyCode })
    return true
  } catch (error) {
    if (error instanceof RangeError) return false
    throw error
  }
}

export default function DashboardPage() {
  const token = useAuthStore((state) => state.accessToken)
  const session = useAuthStore((state) => state.session)
  const { locale, t } = usePreferences()
  const tenantId = session?.tenantId
  const canRead = hasPermission(session, "analytics.read")
  const canReadCurrency = hasPermission(session, "business.read")
  const [period, setPeriod] = useState<DashboardPeriod>("30d")
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const [today, setToday] = useState<Date | null>(null)

  useEffect(() => {
    setToday(new Date())
  }, [])

  useEffect(() => {
    if (!today) return
    const defaultEnd = getLocalDateInputValue(today)
    const defaultStartDate = new Date(today)
    defaultStartDate.setDate(defaultStartDate.getDate() - 29)
    setCustomStart(getLocalDateInputValue(defaultStartDate))
    setCustomEnd(defaultEnd)
  }, [today])

  const dateRange = useMemo(
    () => today
      ? getDashboardDateRange(period, today, customStart, customEnd)
      : null,
    [period, today, customStart, customEnd],
  )

  const summaryQuery = useQuery({
    queryKey: tenantId
      ? analyticsKeys.summary(tenantId, dateRange ?? {})
      : ["analytics", "unauthenticated", "summary", dateRange ?? {}],
    queryFn: () => {
      if (!token || !dateRange) throw new Error("Analytics query is not ready")
      return getAnalyticsSummary(token, dateRange)
    },
    enabled: Boolean(token && tenantId && canRead && dateRange),
    staleTime: 60_000,
  })

  const topProductsQuery = useQuery({
    queryKey: tenantId
      ? analyticsKeys.topProducts(tenantId, dateRange ?? {})
      : ["analytics", "unauthenticated", "top-products", dateRange ?? {}],
    queryFn: () => {
      if (!token || !dateRange) throw new Error("Analytics query is not ready")
      return getTopProducts(token, dateRange)
    },
    enabled: Boolean(token && tenantId && canRead && dateRange),
    staleTime: 60_000,
  })

  const currencyQuery = useQuery({
    queryKey: tenantId
      ? tenantSettingsKeys.detail(tenantId)
      : ["tenant-settings", "unauthenticated"],
    queryFn: () => {
      if (!token || !tenantId) throw new Error("Tenant settings query is not ready")
      return getTenantSettings(token, tenantId)
    },
    enabled: Boolean(token && tenantId && canReadCurrency),
    staleTime: 5 * 60_000,
  })

  if (!canRead) {
    return (
      <UnavailableState
        title={t("Analytics access is restricted")}
        description={t("Your current tenant session does not include the analytics.read permission.")}
      />
    )
  }

  if (!token || !tenantId) {
    return (
      <UnavailableState
        title={t("Analytics is unavailable")}
        description={t("Sign in to load tenant analytics from the verified backend summary contract.")}
      />
    )
  }

  const isRangeInvalid = period === "custom" && today !== null && dateRange === null
  const isAnalyticsLoading = today === null || summaryQuery.isPending || topProductsQuery.isPending
  const hasAnalyticsError = summaryQuery.isError || topProductsQuery.isError
  const summary = summaryQuery.data
  const topProducts = topProductsQuery.data?.items ?? []
  const numberLocale = locale === "id" ? "id-ID" : "en-US"
  const currencyCode = currencyQuery.data?.currencyCode ?? null
  const validCurrencyCode = supportsCurrencyCode(currencyCode, numberLocale)
    ? currencyCode
    : null
  const dateFormatter = new Intl.DateTimeFormat(numberLocale, { dateStyle: "medium" })
  const periodDescription = dateRange?.startDate && dateRange.endDate
    ? `${dateFormatter.format(new Date(dateRange.startDate))} – ${dateFormatter.format(new Date(dateRange.endDate))}`
    : dateRange
      ? t("Showing all available history.")
      : null
  const currencyNotice = !canReadCurrency
    ? t("Your role cannot view the business currency. Values are shown without a currency code.")
    : currencyQuery.isError
      ? t("Business currency could not be loaded. Values are shown without a currency code.")
      : currencyQuery.isPending
        ? t("Currency settings are still loading.")
      : currencyQuery.data && !currencyCode
        ? t("Business currency is not configured. Values are shown without a currency code.")
        : currencyCode && !validCurrencyCode
          ? t("Business currency is invalid. Values are shown without a currency code.")
          : null

  return (
    <>
      <PageHeader
        title={t("Operations dashboard")}
        description={t("Verified tenant analytics generated by the backend summary and top-products endpoints.")}
        actions={
          <label className="flex min-w-40 flex-col gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {t("Reporting period")}
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value as DashboardPeriod)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              <option value="7d">{t("Last 7 days")}</option>
              <option value="30d">{t("Last 30 days")}</option>
              <option value="90d">{t("Last 90 days")}</option>
              <option value="custom">{t("Custom range")}</option>
              <option value="all">{t("All history")}</option>
            </select>
          </label>
        }
      />

      {period === "custom" ? (
        <div className="mb-4 grid max-w-xl gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {t("Start date")}
            <input
              type="date"
              value={customStart}
              max={customEnd || undefined}
              onChange={(event) => setCustomStart(event.target.value)}
              aria-invalid={isRangeInvalid}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {t("End date")}
            <input
              type="date"
              value={customEnd}
              min={customStart || undefined}
              onChange={(event) => setCustomEnd(event.target.value)}
              aria-invalid={isRangeInvalid}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            />
          </label>
        </div>
      ) : null}

      {periodDescription ? (
        <p role="status" className="mb-4 text-sm text-[var(--muted-foreground)]">
          <span className="font-medium text-[var(--foreground)]">{t("Data period")}:</span> {periodDescription}
        </p>
      ) : null}
      {isRangeInvalid ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {t("Choose a valid date range. The start date must be on or before the end date.")}
        </p>
      ) : null}
      {currencyNotice ? (
        <p role="status" className="mb-4 text-sm text-[var(--muted-foreground)]">
          {currencyNotice}
        </p>
      ) : null}

      {hasAnalyticsError ? (
        <UnavailableState
          title={t("Unable to load analytics")}
          description={t("The analytics API is unavailable or rejected this request. No fabricated KPI values are shown.")}
        />
      ) : isRangeInvalid ? null : isAnalyticsLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label={t("Loading…")}>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-xl border border-border bg-card" />
          ))}
        </div>
      ) : summary ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title={t("Total revenue")} value={formatCurrency(summary.totalRevenue, validCurrencyCode, numberLocale)} detail={t("Paid payment total returned by analytics summary")} tone="success" />
            <MetricCard title={t("Total orders")} value={String(summary.totalOrders)} detail={t("Orders in the active tenant scope")} tone="info" />
            <MetricCard title={t("Paid orders")} value={String(summary.paidOrders)} detail={t("Orders currently counted as paid")} tone="success" />
            <MetricCard title={t("Avg order value")} value={formatCurrency(summary.averageOrderValue, validCurrencyCode, numberLocale)} detail={t("Derived by backend summary")} tone="warning" />
          </section>

          <div className="mt-8 grid gap-6 xl:grid-cols-[1.4fr_0.9fr]">
            <section className="rounded-xl border border-border bg-card p-5">
              <SectionHeader title={t("Order and payment status")} />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <MetricCard title={t("Completed orders")} value={String(summary.completedOrders)} detail={t("Completed status count")} tone="success" />
                <MetricCard title={t("Pending orders")} value={String(summary.pendingOrders)} detail={t("Pending status count")} tone="warning" />
                <MetricCard title={t("Cancelled orders")} value={String(summary.cancelledOrders)} detail={t("Cancelled status count")} tone="danger" />
                <MetricCard title={t("Total payments")} value={String(summary.totalPayments)} detail={t("Payment transactions in scope")} tone="info" />
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <SectionHeader title={t("Top products")} />
              {topProducts.length ? (
                <div className="mt-4 space-y-3">
                  {topProducts.map((item, index) => (
                    <div key={item.productId} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-[var(--panel-alt)] px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted-foreground)]">#{index + 1}</p>
                        <p className="mt-1 break-words font-medium text-[var(--foreground)]">{item.name}</p>
                      </div>
                      <StatusBadge tone="info">{item.qtySold} {t("sold")}</StatusBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/30 p-4 text-sm text-[var(--muted-foreground)]">
                  {t("No top-product data is available from the backend for the active scope.")}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </>
  )
}
