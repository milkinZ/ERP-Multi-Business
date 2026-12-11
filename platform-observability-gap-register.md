# Platform Observability Gap Register

## Current Status: OPERATIONAL HISTORY, EXTERNAL PROVIDERS, ALERTING, AND GUARDED RETRY IMPLEMENTED

Readiness, liveness, fixed queue snapshots, persisted worker status, bounded job attempts, scheduler execution history, and safe failed-job summaries are available through authorized contracts. The console receives authenticated WebSocket invalidation signals and falls back to polling when disconnected. Request metrics and redacted 5xx/slow-response event summaries retain selectable 1-hour, 24-hour, and 7-day windows inside the 30-day retention limit. Scheduler and persisted job-attempt history are purged after 30 days. Raw stdout logs, external Prometheus history, CPU/memory, and external alerting remain outside the application. This corresponds to OBS-001 and FE-002 (Resolved with Gap), OPS-001 / OBS-002 (Resolved with Gap).

## Contract Matrix

| Signal                                    | Existing source                                                | Scope / permission                                                                                       | Authoritative                                                                     | Implemented                                                               |
| ----------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Database readiness                        | `GET /health/readiness` → `database.ok`                        | System; platform UI requires platform session                                                            | Yes                                                                               | Yes                                                                       |
| Redis readiness                           | `GET /health/readiness` → `redis.ok`                           | System; platform UI requires platform session                                                            | Yes                                                                               | Yes                                                                       |
| BullMQ readiness                          | `GET /health/readiness` → `bullmq.ok/status`                   | System; platform UI requires platform session                                                            | Yes                                                                               | Yes                                                                       |
| Application liveness                      | `GET /health/liveness` → `success/message/timestamp`           | System; platform UI requires platform session                                                            | Yes                                                                               | Yes                                                                       |
| Queue snapshots                           | `GET /admin/queues` → bounded fixed queue list                 | `super-admin.read`                                                                                       | Yes                                                                               | Yes                                                                       |
| Worker identity/status                    | `GET /super-admin/workers` and `GET /super-admin/workers/:id`  | `super-admin.read`                                                                                       | Persisted worker identity and heartbeat                                           | API and Workers UI                                                        |
| Job attempt history                       | `GET /super-admin/job-executions`                              | `super-admin.read`                                                                                       | Bounded metadata projection, no payload/error/correlation data                    | API and Workers UI                                                        |
| Scheduler run history                     | `GET /super-admin/operational/scheduler-runs`                  | `super-admin.read`                                                                                       | Persisted status/duration and safe error code; 30-day retention                    | Observability UI                                                          |
| Failed-job summaries                      | `GET /super-admin/operational/failed-jobs`                     | `super-admin.read`                                                                                       | Bounded queue/job names, attempts, and failure time; no payload/error              | Jobs UI, read-only                                                        |
| Operational realtime                      | `/platform-operations` WebSocket namespace                     | Valid platform JWT/session and `super-admin.read`                                                        | Redis invalidation signals; clients refetch authorized HTTP contracts              | Observability, Jobs, Workers, and dashboard health with polling fallback  |
| Prometheus metrics                        | `GET /metrics` text exposition; fixed provider queries         | Operational infrastructure                                                                               | External monitoring source                                                        | Platform UI machine metrics                                                |
| Request/error/latency metrics             | Prometheus registry/interceptor plus persisted minute buckets  | API: `GET /super-admin/operational/telemetry`, `super-admin.read`, selectable 1h/24h/7d windows, max 30d | Aggregated database buckets                                                       | Platform UI shows request count, error count, mean latency, and UTC range |
| Operational error/slow-response summaries | HTTP interceptor; only 5xx or >=2s                             | Same API permission and date bounds                                                                      | Redacted event rows; 30-day retention; route template/method/status/duration only | Platform UI; no request body, user/tenant ID, IP, or exception text       |
| Structured application logs               | Loki-backed bounded log query and application stdout/logger   | Platform / `super-admin.read`; one-day window, 100-row cap, 30-day retention                          | External Loki/provider output                                                      | Bounded redacted log view                                                 |
| Audit activity                            | Tenant-scoped `/audit-logs`; platform audit reads are separate | Tenant or explicit platform scope                                                                        | Yes for their own scope                                                           | Not included on observability page                                        |
| CPU/memory/filesystem history             | Loki/Prometheus provider reads with fixed allowlisted queries  | Platform / `super-admin.read`                                                                        | External provider data                                                            | Platform UI machine metrics                                               |

## Remaining Gaps

### BACKEND CONTRACT GAP

- Raw arbitrary Loki/Prometheus queries are not accepted. Arbitrary PromQL, incident storage, and historical incident management remain external unless separately approved.
- No dead-letter queue (DLQ) lifecycle contract exists. Failed-job summaries are safe metadata and manual retry is restricted to one allowlisted job lifecycle.
- External provider availability and retention/collector configuration remain deployment responsibilities.

### FRONTEND GAP

- Observability displays readiness, liveness, bounded queue snapshots, scheduler runs, historical request aggregates, redacted operational event summaries, bounded external logs, and fixed machine metrics. Jobs displays queue snapshots and safe failed-job summaries with guarded manual retry; Workers displays authorized worker identity/heartbeat and safe bounded job attempts.
- The UI intentionally omits audit activity, arbitrary PromQL/log queries, failed-job payloads, and DLQ controls.

### REALTIME INFRASTRUCTURE GAP

- Authenticated WebSocket signals invalidate operational query data; polling continues at a slower safety interval while connected and uses a shorter interval when disconnected.

### SECURITY GAP

- Health endpoints expose dependency status only; the platform UI still requires an authenticated `super-admin.read` session.
- Worker/job reads use explicit platform authorization and avoid frontend-supplied tenant scope.
- Raw log, audit, or additional metrics UI requires authorization, redaction of request bodies/tokens/credentials/provider secrets, and a defined retention policy.

### OPERATIONAL GAP

- External Loki/Prometheus provider availability and alert receiver operation remain deployment responsibilities. In-app request telemetry is best-effort buffered and may drop data at bounded-buffer capacity; failed-job summaries do not replace a DLQ resolution procedure.
