"use client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  EmptyState,
  PageHeader,
  SectionHeader,
  StatusBadge,
  UnavailableState,
} from "@/components/data-display/states";
import { ApiError } from "@/lib/api/client";
import { hasPermission } from "@/lib/permissions";
import {
  getHealth,
  getLiveness,
  getPlatformFailedJobs,
  getPlatformLogs,
  getPlatformMachineMetrics,
  getPlatformOperationalTelemetry,
  getPlatformQueues,
  getPlatformSchedulerRuns,
  platformObservabilityKeys,
  retryPlatformFailedJob,
} from "@/features/platform/api/queries";
import { usePlatformRealtime } from "@/features/platform/hooks/use-platform-realtime";
import { useAuthStore } from "@/stores/auth.store";

function readinessTone(ok: boolean | undefined, isError = false) {
  if (isError || ok === false) return "danger" as const;
  if (ok === true) return "success" as const;
  return "neutral" as const;
}

function readinessLabel(
  ok: boolean | undefined,
  isPending: boolean,
  isError: boolean,
) {
  if (isPending) return "Checking";
  if (isError || ok === undefined) return "Unavailable";
  return ok ? "Ready" : "Down";
}

function HealthSignal({ label, ok }: { label: string; ok: boolean }) {
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-4">
      <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
        {label}
      </p>
      <div className="mt-3 flex items-center justify-between">
        <strong className="text-sm text-[var(--foreground)]">
          {ok ? "Available" : "Unavailable"}
        </strong>
        <StatusBadge tone={readinessTone(ok)}>
          {ok ? "Ready" : "Down"}
        </StatusBadge>
      </div>
    </article>
  );
}

function formatDate(value: string | null) {
  if (!value) return "In progress";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}

export default function ObservabilityPage() {
  const [telemetryWindowHours, setTelemetryWindowHours] = React.useState(24);
  const token = useAuthStore((state) => state.accessToken);
  const session = useAuthStore((state) => state.session);
  const canRead = hasPermission(session, "super-admin.read");
  const canManageSystem = hasPermission(session, "super-admin.manage.system");
  const queryClient = useQueryClient();
  const [retryReasons, setRetryReasons] = React.useState<
    Record<string, string>
  >({});
  const [retryKeys, setRetryKeys] = React.useState<Record<string, string>>({});
  const [logsSearch, setLogsSearch] = React.useState("");
  const isRealtimeConnected = usePlatformRealtime(canRead);
  const refetchInterval = isRealtimeConnected ? 60_000 : 15_000;
  const telemetryRange = React.useMemo(() => {
    const to = new Date();
    return {
      from: new Date(
        to.getTime() - telemetryWindowHours * 60 * 60 * 1000,
      ).toISOString(),
      to: to.toISOString(),
    };
  }, [telemetryWindowHours]);

  const readinessQuery = useQuery({
    queryKey: platformObservabilityKeys.readiness(),
    queryFn: getHealth,
    enabled: Boolean(token && canRead),
    staleTime: 15_000,
    refetchInterval,
  });
  const livenessQuery = useQuery({
    queryKey: platformObservabilityKeys.liveness(),
    queryFn: getLiveness,
    enabled: Boolean(token && canRead),
    staleTime: 15_000,
    refetchInterval,
  });
  const queuesQuery = useQuery({
    queryKey: platformObservabilityKeys.queues(),
    queryFn: () => getPlatformQueues(token as string),
    enabled: Boolean(token && canRead),
    staleTime: 15_000,
    refetchInterval,
  });
  const schedulerRunsQuery = useQuery({
    queryKey: platformObservabilityKeys.schedulerRuns(),
    queryFn: () =>
      getPlatformSchedulerRuns(token as string, { page: 1, limit: 25 }),
    enabled: Boolean(token && canRead),
    staleTime: 15_000,
    refetchInterval,
  });
  const telemetryQuery = useQuery({
    queryKey: [...platformObservabilityKeys.telemetry(), telemetryWindowHours],
    queryFn: () =>
      getPlatformOperationalTelemetry(token as string, telemetryRange),
    enabled: Boolean(token && canRead),
    staleTime: 30_000,
    refetchInterval,
  });
  const logsQuery = useQuery({
    queryKey: [...platformObservabilityKeys.logs(), logsSearch],
    queryFn: () => {
      const to = new Date();
      return getPlatformLogs(
        token as string,
        {
          from: new Date(to.getTime() - 60 * 60 * 1000).toISOString(),
          to: to.toISOString(),
        },
        logsSearch,
      );
    },
    enabled: Boolean(token && canRead),
    staleTime: 30_000,
    refetchInterval,
  });
  const machineMetricsQuery = useQuery({
    queryKey: platformObservabilityKeys.machineMetrics(),
    queryFn: () => getPlatformMachineMetrics(token as string),
    enabled: Boolean(token && canRead),
    staleTime: 30_000,
    refetchInterval,
  });
  const failedJobsQuery = useQuery({
    queryKey: platformObservabilityKeys.failedJobs(),
    queryFn: () => getPlatformFailedJobs(token as string),
    enabled: Boolean(token && canRead),
    staleTime: 15_000,
    refetchInterval,
  });
  const retryMutation = useMutation({
    mutationFn: (input: {
      ref: string;
      reason: string;
      idempotencyKey: string;
    }) =>
      retryPlatformFailedJob(
        token as string,
        input.ref,
        input.reason,
        input.idempotencyKey,
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: platformObservabilityKeys.failedJobs(),
        }),
        queryClient.invalidateQueries({
          queryKey: platformObservabilityKeys.queues(),
        }),
      ]);
    },
  });

  if (!canRead)
    return (
      <UnavailableState
        title="Observability access is restricted"
        description="Your platform session does not include the super-admin read permission."
      />
    );
  if (!token)
    return (
      <UnavailableState
        title="Platform authentication is required"
        description="Sign in with an authorized platform operator session to view operational signals."
      />
    );

  const readiness = readinessQuery.data?.data;
  const ready = Boolean(
    readiness?.database?.ok && readiness?.redis?.ok && readiness?.bullmq?.ok,
  );
  const overallLabel = readinessLabel(
    ready,
    readinessQuery.isPending,
    readinessQuery.isError,
  );

  return (
    <>
      <PageHeader
        eyebrow="Platform console / live signals"
        title="Observability"
        description="Current request-time health, liveness, and bounded queue snapshots from authoritative platform endpoints."
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge tone={isRealtimeConnected ? "success" : "warning"}>
              {isRealtimeConnected ? "Realtime connected" : "Polling fallback"}
            </StatusBadge>
            {schedulerRunsQuery.data?.data.some(
              (run) => run.status === "FAILED",
            ) ? (
              <StatusBadge tone="danger">Scheduler failures</StatusBadge>
            ) : null}
            <StatusBadge tone={readinessTone(ready, readinessQuery.isError)}>
              {overallLabel}
            </StatusBadge>
          </div>
        }
      />
      <label htmlFor="external-log-search" className="sr-only">
        Search redacted logs
      </label>
      <Input
        id="external-log-search"
        value={logsSearch}
        onChange={(event) => setLogsSearch(event.target.value.slice(0, 80))}
        placeholder="Search message text"
        className="mb-4 w-full rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 text-sm text-[var(--foreground)]"
      />

      <Card
        aria-labelledby="system-health-heading"
        className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="System health"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Request-time readiness
            </span>
          }
        />
        {readinessQuery.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : readinessQuery.isError ? (
          <UnavailableState
            title="Readiness unavailable"
            description={
              readinessQuery.error instanceof ApiError
                ? readinessQuery.error.message
                : "The readiness endpoint could not be reached."
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            <HealthSignal
              label="Database"
              ok={Boolean(readiness?.database.ok)}
            />
            <HealthSignal label="Redis" ok={Boolean(readiness?.redis.ok)} />
            <HealthSignal label="BullMQ" ok={Boolean(readiness?.bullmq.ok)} />
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="scheduler-runs-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Scheduler run history"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              {schedulerRunsQuery.data?.retentionDays ?? 30}-day retention
            </span>
          }
        />
        {schedulerRunsQuery.isPending ? (
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : schedulerRunsQuery.isError ? (
          <UnavailableState
            title="Scheduler history unavailable"
            description="The authorized scheduler history endpoint could not be reached."
          />
        ) : !schedulerRunsQuery.data?.data.length ? (
          <EmptyState
            title="No scheduler runs recorded"
            description="Scheduler executions will appear here after the next scheduled run."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-full text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-[var(--border)] text-xs uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                  {[
                    "Scheduler",
                    "Status",
                    "Started",
                    "Duration",
                    "Error code",
                  ].map((heading) => (
                    <TableHead key={heading} className="px-3 py-3">
                      {heading}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedulerRunsQuery.data.data.map((run) => (
                  <TableRow
                    key={run.id}
                    className="border-b border-[var(--border)] last:border-0"
                  >
                    <TableHead
                      scope="row"
                      className="px-3 py-3 font-medium text-[var(--foreground)]"
                    >
                      {run.schedulerName}
                    </TableHead>
                    <TableCell className="px-3 py-3">
                      <StatusBadge
                        tone={
                          run.status === "SUCCEEDED"
                            ? "success"
                            : run.status === "FAILED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {run.status}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {formatDate(run.startedAt)}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {run.durationMs === null ? "—" : `${run.durationMs} ms`}
                    </TableCell>
                    <TableCell className="px-3 py-3 font-mono text-xs text-[var(--muted-foreground)]">
                      {run.errorCode ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="liveness-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Application liveness"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Process-alive signal
            </span>
          }
        />
        {livenessQuery.isPending ? (
          <div className="h-16 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : livenessQuery.isError ? (
          <UnavailableState
            title="Liveness unavailable"
            description="The liveness endpoint could not be reached."
          />
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-[var(--foreground)]">
                {livenessQuery.data?.message}
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                Observed {livenessQuery.data?.timestamp}
              </p>
            </div>
            <StatusBadge
              tone={livenessQuery.data?.success ? "success" : "danger"}
            >
              {livenessQuery.data?.success ? "Alive" : "Unavailable"}
            </StatusBadge>
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="queue-health-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Queue health"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Bounded BullMQ snapshots
            </span>
          }
        />
        {queuesQuery.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : queuesQuery.isError ? (
          <UnavailableState
            title="Queue snapshots unavailable"
            description={
              queuesQuery.error instanceof ApiError &&
              queuesQuery.error.status === 403
                ? "This platform session is not authorized to read queue snapshots."
                : "The queue monitor endpoint could not be reached."
            }
          />
        ) : !queuesQuery.data?.data.length ? (
          <EmptyState
            title="No queue snapshots"
            description="The queue monitor returned no queue records."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-full text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-[var(--border)] text-xs uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                  {[
                    "Queue",
                    "Waiting",
                    "Active",
                    "Delayed",
                    "Failed",
                    "Completed",
                  ].map((heading) => (
                    <TableHead key={heading} className="px-3 py-3">
                      {heading}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {queuesQuery.data?.data.map((queue) => (
                  <TableRow
                    key={queue.name}
                    className="border-b border-[var(--border)] last:border-0"
                  >
                    <TableHead
                      scope="row"
                      className="px-3 py-3 font-medium text-[var(--foreground)]"
                    >
                      {queue.name}
                    </TableHead>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {queue.waiting}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {queue.active}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {queue.delayed}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {queue.failed}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                      {queue.completed}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="machine-metrics-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Machine metrics"
          action={
            machineMetricsQuery.data?.grafanaUrl ? (
              <a
                href={machineMetricsQuery.data.grafanaUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-[var(--primary)]"
              >
                Open Grafana
              </a>
            ) : (
              <span className="text-xs text-[var(--muted-foreground)]">
                Prometheus / node exporter
              </span>
            )
          }
        />
        {machineMetricsQuery.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : machineMetricsQuery.isError ? (
          <UnavailableState
            title="Machine metrics unavailable"
            description="Configure the existing Prometheus provider and node exporter scrape targets to view host metrics."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {Object.entries(machineMetricsQuery.data.metrics).map(
              ([name, series]) => (
                <article
                  key={name}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-4"
                >
                  <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                    {name.replace("Percent", "")}
                  </p>
                  {!series.length ? (
                    <p className="mt-3 text-sm text-[var(--muted-foreground)]">
                      No node exporter samples
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {series.map((item, index) => {
                        const latest = item.values[item.values.length - 1];
                        return (
                          <li
                            key={`${item.instance ?? "node"}-${item.mountpoint ?? index}`}
                            className="flex items-center justify-between gap-3 text-sm"
                          >
                            <span className="truncate text-[var(--muted-foreground)]">
                              {item.instance ?? "Unknown host"}
                              {item.mountpoint ? ` · ${item.mountpoint}` : ""}
                            </span>
                            <strong className="shrink-0 text-[var(--foreground)]">
                              {latest?.value === null || latest === undefined
                                ? "—"
                                : `${latest.value.toFixed(1)}%`}
                            </strong>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              ),
            )}
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="failed-jobs-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Failed jobs / DLQ"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Metadata only · one guarded retry per job
            </span>
          }
        />
        {failedJobsQuery.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : failedJobsQuery.isError ? (
          <UnavailableState
            title="Failed-job metadata unavailable"
            description="The protected queue inspection endpoint could not be reached."
          />
        ) : !failedJobsQuery.data?.length ? (
          <EmptyState
            title="No failed jobs"
            description="Failed jobs will appear here without their payloads or raw error details."
          />
        ) : (
          <div className="space-y-3">
            {failedJobsQuery.data.map((job) => (
              <article
                key={job.ref}
                className="rounded-2xl border border-[var(--border)] bg-[var(--panel-alt)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[var(--foreground)]">
                      {job.queueName} · {job.jobName}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      Failed {formatDate(job.failedAt)} · attempts{" "}
                      {job.attemptsMade}/{job.maxAttempts}
                    </p>
                  </div>
                  <StatusBadge tone={job.retryEligible ? "warning" : "neutral"}>
                    {job.retryEligible ? "Retry eligible" : "Read only"}
                  </StatusBadge>
                </div>
                {job.retryEligible && canManageSystem ? (
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <label
                      className="sr-only"
                      htmlFor={`retry-reason-${job.ref}`}
                    >
                      Operator retry reason
                    </label>
                    <Input
                      id={`retry-reason-${job.ref}`}
                      value={retryReasons[job.ref] ?? ""}
                      onChange={(event) =>
                        setRetryReasons((current) => ({
                          ...current,
                          [job.ref]: event.target.value,
                        }))
                      }
                      maxLength={500}
                      placeholder="Required reason for this manual retry"
                      className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-sm text-[var(--foreground)]"
                    />
                    <Button
                      type="button"
                      disabled={
                        (retryReasons[job.ref]?.trim().length ?? 0) < 5 ||
                        retryMutation.isPending
                      }
                      onClick={() => {
                        const reason = retryReasons[job.ref]?.trim() ?? "";
                        if (
                          !window.confirm(
                            `Retry ${job.queueName} / ${job.jobName} once? The job payload will not be changed.`,
                          )
                        ) {
                          return;
                        }
                        const idempotencyKey =
                          retryKeys[job.ref] ?? crypto.randomUUID();
                        setRetryKeys((current) => ({
                          ...current,
                          [job.ref]: idempotencyKey,
                        }));
                        retryMutation.mutate({
                          ref: job.ref,
                          reason,
                          idempotencyKey,
                        });
                      }}
                      className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {retryMutation.isPending &&
                      retryMutation.variables?.ref === job.ref
                        ? "Submitting..."
                        : "Confirm retry"}
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
            {retryMutation.isError ? (
              <p role="alert" className="text-sm text-[var(--danger)]">
                {retryMutation.error instanceof ApiError
                  ? retryMutation.error.message
                  : "The manual retry could not be submitted."}
              </p>
            ) : null}
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="external-logs-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="External logs"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Redacted · last hour · {logsQuery.data?.retentionDays ?? 30}-day
              retention
            </span>
          }
        />
        {logsQuery.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : logsQuery.isError ? (
          <UnavailableState
            title="External logs unavailable"
            description="Configure Loki or the deployed centralized log provider to enable log search."
          />
        ) : !logsQuery.data?.entries.length ? (
          <EmptyState
            title="No log entries in this window"
            description="Only redacted API and worker logs are returned; credentials, payloads, and identifiers are excluded."
          />
        ) : (
          <div className="max-h-[32rem] space-y-2 overflow-auto">
            {logsQuery.data.entries.map((entry, index) => (
              <article
                key={`${entry.timestamp}-${index}`}
                className="rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    tone={
                      entry.level === "error" || entry.level === "fatal"
                        ? "danger"
                        : "neutral"
                    }
                  >
                    {entry.level}
                  </StatusBadge>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {entry.service} · {entry.environment}
                  </span>
                  <time className="ml-auto text-xs text-[var(--muted-foreground)]">
                    {formatDate(entry.timestamp)}
                  </time>
                </div>
                <p className="mt-2 break-words font-mono text-xs text-[var(--foreground)]">
                  {entry.message}
                </p>
              </article>
            ))}
          </div>
        )}
      </Card>

      <Card
        aria-labelledby="historical-telemetry-heading"
        className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-5 "
      >
        <SectionHeader
          title="Historical telemetry"
          action={
            <span className="text-xs text-[var(--muted-foreground)]">
              Aggregated request metrics · 30-day retention
            </span>
          }
        />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-[var(--muted-foreground)]">
            Window:
          </span>
          {[
            { hours: 1, label: "1 hour" },
            { hours: 24, label: "24 hours" },
            { hours: 24 * 7, label: "7 days" },
          ].map(({ hours, label }) => (
            <Button
              key={hours}
              type="button"
              aria-pressed={telemetryWindowHours === hours}
              onClick={() => setTelemetryWindowHours(hours)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                telemetryWindowHours === hours
                  ? "border-[var(--primary)] bg-[var(--primary)] text-primary-foreground"
                  : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--panel-alt)]"
              }`}
            >
              {label}
            </Button>
          ))}
          {telemetryQuery.data && (
            <span className="ml-auto text-xs text-[var(--muted-foreground)]">
              {new Date(telemetryQuery.data.range.from).toLocaleString(
                undefined,
                { timeZone: "UTC", timeZoneName: "short" },
              )}{" "}
              –{" "}
              {new Date(telemetryQuery.data.range.to).toLocaleString(
                undefined,
                { timeZone: "UTC", timeZoneName: "short" },
              )}
            </span>
          )}
        </div>
        {telemetryQuery.isPending ? (
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--muted)]" />
        ) : telemetryQuery.isError ? (
          <UnavailableState
            title="Historical telemetry unavailable"
            description={
              telemetryQuery.error instanceof ApiError &&
              telemetryQuery.error.status === 403
                ? "This platform session is not authorized to read operational telemetry."
                : "The telemetry endpoint could not be reached."
            }
          />
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
                Request aggregates · selected window
              </h3>
              {!telemetryQuery.data.metrics.length ? (
                <EmptyState
                  title="No historical metrics yet"
                  description="Aggregated request data will appear after the first telemetry flush."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-full text-left text-sm">
                    <TableHeader>
                      <TableRow className="border-b border-[var(--border)] text-xs uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
                        {[
                          "Route",
                          "Method",
                          "Status",
                          "Requests",
                          "Errors",
                          "Average ms",
                        ].map((heading) => (
                          <TableHead key={heading} className="px-3 py-3">
                            {heading}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {telemetryQuery.data.metrics.map((metric) => (
                        <TableRow
                          key={`${metric.method}-${metric.route}-${metric.statusClass}`}
                          className="border-b border-[var(--border)] last:border-0"
                        >
                          <TableHead
                            scope="row"
                            className="px-3 py-3 font-mono text-xs font-medium text-[var(--foreground)]"
                          >
                            {metric.route}
                          </TableHead>
                          <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                            {metric.method}
                          </TableCell>
                          <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                            {metric.statusClass}
                          </TableCell>
                          <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                            {metric.requestCount.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                            {metric.errorCount.toLocaleString()}
                          </TableCell>
                          <TableCell className="px-3 py-3 text-[var(--muted-foreground)]">
                            {metric.requestCount
                              ? Math.round(
                                  metric.durationTotalMs / metric.requestCount,
                                ).toLocaleString()
                              : "0"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
                Redacted operational events
              </h3>
              {!telemetryQuery.data.events.length ? (
                <EmptyState
                  title="No operational events"
                  description="Only server errors and slow responses are recorded; request bodies, identifiers, and raw error text are excluded."
                />
              ) : (
                <div className="space-y-2">
                  {telemetryQuery.data.events.map((event) => (
                    <article
                      key={event.id}
                      className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          tone={event.level === "ERROR" ? "danger" : "neutral"}
                        >
                          {event.level}
                        </StatusBadge>
                        <span className="text-sm font-medium text-[var(--foreground)]">
                          {event.eventType.replaceAll("_", " ")}
                        </span>
                        <span className="font-mono text-xs text-[var(--muted-foreground)]">
                          {event.method} {event.route}
                        </span>
                        <span className="text-xs text-[var(--muted-foreground)]">
                          HTTP {event.statusCode} ·{" "}
                          {event.durationMs.toLocaleString()} ms
                        </span>
                      </div>
                      <time className="text-xs text-[var(--muted-foreground)]">
                        {new Date(event.createdAt).toLocaleString(undefined, {
                          timeZone: "UTC",
                          timeZoneName: "short",
                        })}
                      </time>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
