"use client"
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { DateRangePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React, { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { ApiError } from "@/lib/api/client"
import { usePreferences } from "@/providers/preferences-provider"
import type { TranslationValues } from "@/lib/i18n"
import {
  getKitchenAnalytics,
  kitchenKeys,
  type KitchenOutlet,
  type KitchenStation,
} from "@/features/erp/kitchen/api/queries"

function formatDuration(
  seconds: number | null,
  t: (text: string, values?: TranslationValues) => string,
) {
  if (seconds === null) return "—"
  const minutes = Math.round(seconds / 60)
  return t(minutes === 1 ? "{count} minute" : "{count} minutes", {
    count: minutes,
  })
}

export function KitchenAnalyticsPanel({
  tenantId,
  accessToken,
  outlets,
  stations,
  outletId: scopedOutletId,
}: {
  tenantId: string
  accessToken: string
  outlets: KitchenOutlet[]
  stations: KitchenStation[]
  outletId: string | null
}) {
  const { t } = usePreferences()
  const today = new Date().toISOString().slice(0, 10)
  const previousMonth = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
  const [startDate, setStartDate] = useState(previousMonth)
  const [endDate, setEndDate] = useState(today)
  const [outletFilter, setOutletFilter] = useState(scopedOutletId ?? "")
  const [stationFilter, setStationFilter] = useState("")
  const filters = {
    startDate,
    endDate,
    ...(scopedOutletId || outletFilter
      ? { outletId: scopedOutletId ?? outletFilter }
      : {}),
    ...(stationFilter ? { stationId: stationFilter } : {}),
  }
  const query = useQuery({
    queryKey: kitchenKeys.analytics(tenantId, filters),
    queryFn: () => getKitchenAnalytics(accessToken, filters),
    enabled: Boolean(startDate && endDate),
  })

  return (
    <Card className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">{t("Kitchen analytics")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("Ticket volume, queue wait, cook duration, and item-level preparation SLA.")}
      </p>
      <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <DateRangePicker
          startId="kitchen-analytics-from"
          endId="kitchen-analytics-to"
          startLabel={t("From")}
          endLabel={t("To")}
          startValue={startDate}
          endValue={endDate}
          endMax={today}
          onStartValueChange={setStartDate}
          onEndValueChange={setEndDate}
          className="sm:col-span-2 lg:col-span-2"
        />
        {!scopedOutletId ? (
          <label className="text-xs font-medium text-muted-foreground">
            {t("Outlet")}
            <Select
              value={outletFilter}
              onChange={(event) => setOutletFilter(event.target.value)}
              className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">All outlets</option>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>{outlet.name}</option>
              ))}
            </Select>
          </label>
        ) : null}
        <label className="text-xs font-medium text-muted-foreground">
          {t("Station")}
          <Select
            value={stationFilter}
            onChange={(event) => setStationFilter(event.target.value)}
            className="mt-1 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="">All stations</option>
            {stations.map((station) => (
              <option key={station.id} value={station.id}>{station.name}</option>
            ))}
          </Select>
        </label>
      </div>
      {query.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("Loading Kitchen analytics…")}</p>
      ) : query.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {query.error instanceof ApiError
            ? query.error.message
            : t("Kitchen analytics could not be loaded.")}
        </p>
      ) : query.data ? (
        <>
          <p className="mt-4 rounded-xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">
            {t(
              query.data.totalTickets === 1
                ? "{count} ticket released in this date range"
                : "{count} tickets released in this date range",
              { count: query.data.totalTickets },
            )}
          </p>
          <div className="mt-4 overflow-x-auto">
            <Table className="min-w-full text-left text-sm">
              <TableHeader className="text-xs uppercase tracking-wide text-muted-foreground">
                <TableRow>
                  <TableHead className="px-3 py-2">{t("Station")}</TableHead>
                  <TableHead className="px-3 py-2">{t("Tickets")}</TableHead>
                  <TableHead className="px-3 py-2">{t("Avg wait")}</TableHead>
                  <TableHead className="px-3 py-2">{t("Avg cook")}</TableHead>
                  <TableHead className="px-3 py-2">{t("SLA on target")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.stations.map((station) => (
                  <TableRow
                    key={station.stationId ?? "unassigned"}
                    className="border-t border-border"
                  >
                    <TableCell className="px-3 py-3 font-medium text-foreground">{station.stationName}</TableCell>
                    <TableCell className="px-3 py-3">{station.ticketCount}</TableCell>
                    <TableCell className="px-3 py-3">{formatDuration(station.averageWaitSeconds, t)}</TableCell>
                    <TableCell className="px-3 py-3">{formatDuration(station.averageCookSeconds, t)}</TableCell>
                    <TableCell className="px-3 py-3">
                      {station.slaPercent === null
                        ? t("No completed timed items")
                        : `${station.slaPercent}% (${station.onTimeItems}/${station.timedItems})`}
                    </TableCell>
                  </TableRow>
                ))}
                {!query.data.stations.length ? (
                  <TableRow><TableCell className="px-3 py-4 text-muted-foreground" colSpan={5}>{t("No tickets in this date range.")}</TableCell></TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </Card>
  )
}
