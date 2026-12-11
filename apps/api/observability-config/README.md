# Operational observability integrations

The application integrates with the observability providers already operated by
the deployment. It does not start a second Loki, Prometheus, Grafana, or node
exporter stack.

## Logs

API and worker emit structured JSON logs with `service` (`erp-api` or
`erp-worker`) and `environment` fields. The production collector should parse
the JSON fields and promote only those two fields to Loki labels. Set
`OBSERVABILITY_ENV` consistently for both processes and configure the existing
Loki deployment for 30-day retention.

The API reads logs through `GET /super-admin/operational/logs`. It allows a
bounded one-day query window within 30-day retention, caps results at 100,
supports literal message search, and returns only the service, level,
timestamp, and redacted message. Configure `LOKI_URL`; use
`LOKI_BEARER_TOKEN` and `LOKI_TENANT_ID` when required by the existing Loki
deployment. Provider failures are reported as service-unavailable responses;
they are not replaced with empty successful results.

Both processes redact request headers, request URLs/bodies, credentials,
tokens, email addresses, phone fields, and user/tenant/job identifiers before
emitting logs. The API `/metrics` scrape endpoint accepts
`METRICS_BEARER_TOKEN`; otherwise, protect it with deployment-level network
controls.

## Machine metrics

The platform console reads fixed CPU, memory, and filesystem queries through
the configured `PROMETHEUS_URL`; arbitrary PromQL is not accepted. The
existing Prometheus deployment must scrape node exporter targets and attach
the `environment` label matching `OBSERVABILITY_ENV`. Protect Prometheus with
`PROMETHEUS_BEARER_TOKEN` if it requires authentication. `GRAFANA_URL` is an
optional link to the existing Grafana deployment.

Set provider URLs to HTTPS in production. Keep provider credentials in the
deployment secret store, not in source control.

## External alerts

When `ALERTING_ENABLED=true`, configure an HTTPS webhook whose exact hostname
is present in `ALERT_WEBHOOK_ALLOWED_HOSTS`, and provide a random
`ALERT_WEBHOOK_HMAC_SECRET` of at least 32 characters. Receivers verify the
`X-ERP-Alert-Signature: sha256=<hex>` HMAC-SHA256 over the exact request body.
Alert bodies contain bounded operational labels, not raw errors or request
payloads.

## Failed-job workflow

`GET /super-admin/operational/failed-jobs` returns metadata only and opaque,
short-lived references. Manual retry requires `super-admin.manage.system`, a
reason, an idempotency key, and operator confirmation in the console. Only an
exhausted inventory reservation-expiration job with the expected action is
eligible. The handler is idempotent; database uniqueness permits one manual
retry per BullMQ job lifecycle. Retry requests and outcomes are recorded in
the platform audit log. Bull Board is intentionally not mounted because its
UI exposes payloads and unrestricted queue controls.
