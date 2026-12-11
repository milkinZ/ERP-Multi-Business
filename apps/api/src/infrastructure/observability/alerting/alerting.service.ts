import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'node:crypto';

import type { ObservabilityConfig } from '../../config/observability.config';

const ALERT_COOLDOWN_MS = 5 * 60_000;
const MAX_ALERT_FINGERPRINTS = 500;
const MAX_DELIVERY_ATTEMPTS = 3;
const DELIVERY_TIMEOUT_MS = 5_000;

type AlertPayload = {
  id: string;
  type: 'erp.operational.alert';
  occurredAt: string;
  environment: string;
  service: 'erp-api';
  severity: 'warning' | 'error' | 'critical';
  source: string;
  summary: string;
  labels: Record<string, string | number>;
};

@Injectable()
export class AlertingService {
  private readonly logger = new Logger(AlertingService.name);
  private readonly enabled: boolean;
  private readonly webhookUrl?: URL;
  private readonly webhookSecret?: string;
  private readonly environment: string;
  private readonly highErrorRateThreshold: number;
  private readonly highResponseTimeMs: number;
  private readonly queueBacklogThreshold: number;
  private readonly outboxStuckThreshold: number;
  private readonly lastSentAt = new Map<string, number>();

  private recentErrors = 0;
  private totalRequests = 0;
  private windowStart = Date.now();
  private readonly windowMs = 60_000;

  constructor(private readonly config: ConfigService) {
    const alerting =
      this.config.get<ObservabilityConfig>('observability')?.alerting;
    this.enabled = alerting?.enabled ?? false;
    this.environment = alerting?.environment ?? 'unknown';
    this.highErrorRateThreshold = alerting?.highErrorRateThreshold ?? 0.05;
    this.highResponseTimeMs = alerting?.highResponseTimeMs ?? 2_000;
    this.queueBacklogThreshold = alerting?.queueBacklogThreshold ?? 100;
    this.outboxStuckThreshold = alerting?.outboxStuckThreshold ?? 100;

    if (!this.enabled) return;
    const allowedHosts = alerting?.webhookAllowedHosts ?? [];
    const secret = alerting?.webhookSecret;
    let url: URL | undefined;
    try {
      url = alerting?.webhookUrl ? new URL(alerting.webhookUrl) : undefined;
    } catch {
      url = undefined;
    }

    if (
      !url ||
      url.protocol !== 'https:' ||
      url.username.length > 0 ||
      url.password.length > 0 ||
      !allowedHosts.includes(url.hostname.toLowerCase()) ||
      !secret ||
      secret.length < 32
    ) {
      throw new Error(
        'External alerting requires an HTTPS webhook on the exact hostname allowlist and an HMAC secret of at least 32 characters.',
      );
    }
    this.webhookUrl = url;
    this.webhookSecret = secret;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  recordRequest(ok: boolean): void {
    this.totalRequests++;
    if (!ok) this.recentErrors++;
    this.maybeEvaluate();
  }

  recordError(source: string, _detail: string): void {
    void _detail;
    if (!this.enabled) return;
    void this.dispatch({
      severity: 'error',
      source: this.safeLabel(source),
      summary: 'An operational error was recorded.',
      labels: {},
    });
  }

  recordQueueBacklog(queue: string, waiting: number): void {
    if (!this.enabled || waiting <= this.queueBacklogThreshold) return;
    void this.dispatch({
      severity: 'warning',
      source: 'queue-backlog',
      summary: 'Queue backlog exceeded the configured threshold.',
      labels: {
        queue: this.safeLabel(queue),
        waiting,
        threshold: this.queueBacklogThreshold,
      },
    });
  }

  recordOutboxBacklog(outboxCount: number): void {
    if (!this.enabled || outboxCount <= this.outboxStuckThreshold) return;
    void this.dispatch({
      severity: 'warning',
      source: 'outbox-backlog',
      summary: 'Outbox backlog exceeded the configured threshold.',
      labels: { count: outboxCount, threshold: this.outboxStuckThreshold },
    });
  }

  recordSlowResponse(route: string, durationMs: number): void {
    if (!this.enabled || durationMs <= this.highResponseTimeMs) return;
    void this.dispatch({
      severity: 'warning',
      source: 'http-latency',
      summary: 'HTTP request exceeded the configured latency threshold.',
      labels: {
        route: this.safeLabel(route),
        durationMs,
        thresholdMs: this.highResponseTimeMs,
      },
    });
  }

  private maybeEvaluate(): void {
    if (!this.enabled) return;
    const now = Date.now();
    if (now - this.windowStart < this.windowMs) return;

    const rate =
      this.totalRequests > 0 ? this.recentErrors / this.totalRequests : 0;
    if (rate > this.highErrorRateThreshold) {
      void this.dispatch({
        severity: 'critical',
        source: 'http-error-rate',
        summary: 'HTTP error rate exceeded the configured threshold.',
        labels: {
          errorRatePercent: Number((rate * 100).toFixed(2)),
          thresholdPercent: Number(
            (this.highErrorRateThreshold * 100).toFixed(2),
          ),
        },
      });
    }

    this.recentErrors = 0;
    this.totalRequests = 0;
    this.windowStart = now;
  }

  private async dispatch(
    alert: Omit<
      AlertPayload,
      'id' | 'type' | 'occurredAt' | 'environment' | 'service'
    >,
  ): Promise<void> {
    if (!this.webhookUrl || !this.webhookSecret) return;
    const fingerprint = `${alert.severity}:${alert.source}`;
    const now = Date.now();
    const previous = this.lastSentAt.get(fingerprint);
    if (previous !== undefined && now - previous < ALERT_COOLDOWN_MS) return;
    this.lastSentAt.set(fingerprint, now);
    this.trimFingerprints(now);

    const payload: AlertPayload = {
      ...alert,
      id: randomUUID(),
      type: 'erp.operational.alert',
      occurredAt: new Date(now).toISOString(),
      environment: this.environment,
      service: 'erp-api',
    };
    const body = JSON.stringify(payload);
    const signature = createHmac('sha256', this.webhookSecret)
      .update(body)
      .digest('hex');

    for (let attempt = 1; attempt <= MAX_DELIVERY_ATTEMPTS; attempt++) {
      try {
        const response = await fetch(this.webhookUrl, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
          headers: {
            'content-type': 'application/json',
            'x-erp-alert-signature': `sha256=${signature}`,
            'x-erp-alert-id': payload.id,
          },
          body,
        });
        if (response.ok) return;
        if (response.status < 500 && response.status !== 429) {
          this.lastSentAt.delete(fingerprint);
          this.logger.warn(
            `External alert delivery rejected with HTTP ${response.status}`,
          );
          return;
        }
        if (attempt === MAX_DELIVERY_ATTEMPTS) {
          this.lastSentAt.delete(fingerprint);
          this.logger.warn(
            `External alert delivery failed after ${attempt} attempts (HTTP ${response.status})`,
          );
          return;
        }
      } catch (error) {
        if (attempt === MAX_DELIVERY_ATTEMPTS) {
          this.lastSentAt.delete(fingerprint);
          this.logger.warn(
            `External alert delivery failed after ${attempt} attempts (${error instanceof Error ? error.name : 'UnknownError'})`,
          );
          return;
        }
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 100 * 2 ** (attempt - 1)),
      );
    }
  }

  private safeLabel(value: string): string {
    return /^[A-Za-z0-9_.:/-]{1,120}$/.test(value) ? value : 'redacted';
  }

  private trimFingerprints(now: number): void {
    for (const [fingerprint, sentAt] of this.lastSentAt) {
      if (now - sentAt >= ALERT_COOLDOWN_MS) {
        this.lastSentAt.delete(fingerprint);
      }
    }
    while (this.lastSentAt.size > MAX_ALERT_FINGERPRINTS) {
      const oldest = this.lastSentAt.keys().next();
      if (oldest.done) break;
      this.lastSentAt.delete(oldest.value);
    }
  }
}
