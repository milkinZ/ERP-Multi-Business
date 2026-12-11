import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { maskForLogging } from '../security-masking';

const LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_LOG_RANGE_MS = 24 * 60 * 60 * 1_000;
const MAX_LOG_ENTRIES = 100;
const METRIC_RANGE_MS = 60 * 60 * 1_000;
const METRIC_STEP_SECONDS = 60;

type LokiResponse = {
  status?: unknown;
  data?: {
    resultType?: unknown;
    result?: Array<{
      stream?: Record<string, string>;
      values?: Array<[string, string]>;
    }>;
  };
};

type PrometheusResponse = {
  status?: unknown;
  data?: {
    resultType?: unknown;
    result?: Array<{
      metric?: Record<string, string>;
      values?: Array<[number, string]>;
    }>;
  };
};

@Injectable()
export class ExternalObservabilityService {
  private readonly logger = new Logger(ExternalObservabilityService.name);
  private readonly environment: string;

  constructor(private readonly config: ConfigService) {
    this.environment =
      this.config.get<string>('observability.environment') ??
      this.config.get<string>('OBSERVABILITY_ENV') ??
      this.config.get<string>('NODE_ENV') ??
      process.env.OBSERVABILITY_ENV ??
      process.env.NODE_ENV ??
      'development';
  }

  async getLogs(query: {
    from?: string;
    to?: string;
    limit?: number;
    search?: string;
  }) {
    const endpoint = this.providerUrl('LOKI_URL');
    const { from, to } = this.resolveLogRange(query.from, query.to);
    const limit = Math.min(Math.max(query.limit ?? 50, 1), MAX_LOG_ENTRIES);
    const search = query.search?.trim();
    if (
      search &&
      (search.length > 80 ||
        search.split('').some((character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127;
        }))
    ) {
      throw new BadRequestException('Log search text is invalid or too long');
    }
    const params = new URLSearchParams({
      query: `{service=~"erp-api|erp-worker",environment="${this.environment}"}${search ? ` |= ${JSON.stringify(search)}` : ''}`,
      start: String(BigInt(from.getTime()) * 1_000_000n),
      end: String(BigInt(to.getTime()) * 1_000_000n),
      limit: String(limit),
      direction: 'backward',
    });
    const response = await this.request<LokiResponse>(
      'loki',
      new URL(`loki/api/v1/query_range?${params.toString()}`, endpoint),
      this.providerHeaders('LOKI_BEARER_TOKEN', 'LOKI_TENANT_ID'),
    );
    if (
      response.status !== 'success' ||
      response.data?.resultType !== 'streams' ||
      !Array.isArray(response.data.result)
    ) {
      throw new ServiceUnavailableException(
        'Log provider returned an unsupported response',
      );
    }

    const entries = response.data.result
      .flatMap((stream) =>
        (stream.values ?? []).map(([timestamp, line]) => ({
          timestamp: this.lokiTimestamp(timestamp),
          service: this.safeService(stream.stream?.service),
          environment: this.environment,
          level: this.logField(line, 'level') ?? 'info',
          message: this.logMessage(line),
        })),
      )
      .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
      .slice(0, limit);

    return {
      range: { from, to },
      retentionDays: 30,
      entries,
    };
  }

  async getMachineMetrics() {
    const endpoint = this.providerUrl('PROMETHEUS_URL');
    const to = new Date();
    const from = new Date(to.getTime() - METRIC_RANGE_MS);
    const environment = this.environment;
    const queries = {
      cpuUsagePercent: `100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle",environment="${environment}"}[5m])))`,
      memoryUsagePercent: `100 * (1 - (node_memory_MemAvailable_bytes{environment="${environment}"} / node_memory_MemTotal_bytes{environment="${environment}"}))`,
      diskUsagePercent: `100 * (1 - (node_filesystem_avail_bytes{fstype!~"tmpfs|overlay|squashfs",environment="${environment}"} / node_filesystem_size_bytes{fstype!~"tmpfs|overlay|squashfs",environment="${environment}"}))`,
    };
    const results = await Promise.all(
      Object.entries(queries).map(
        async ([name, expression]) =>
          [
            name,
            await this.queryPrometheusRange(endpoint, expression, from, to),
          ] as const,
      ),
    );

    return {
      range: {
        from,
        to,
        stepSeconds: METRIC_STEP_SECONDS,
      },
      metrics: Object.fromEntries(results),
      grafanaUrl: this.safeGrafanaUrl(),
    };
  }

  getProviderStatus() {
    return {
      logs: Boolean(this.config.get<string>('LOKI_URL')),
      machineMetrics: Boolean(this.config.get<string>('PROMETHEUS_URL')),
      grafanaUrl: this.safeGrafanaUrl(),
      environment: this.environment,
    };
  }

  private resolveLogRange(fromValue?: string, toValue?: string) {
    const now = new Date();
    const to = toValue ? new Date(toValue) : now;
    const from = fromValue
      ? new Date(fromValue)
      : new Date(to.getTime() - 60 * 60 * 1_000);
    if (
      !Number.isFinite(from.getTime()) ||
      !Number.isFinite(to.getTime()) ||
      from >= to ||
      to > now ||
      from.getTime() < now.getTime() - LOG_RETENTION_MS ||
      to.getTime() - from.getTime() > MAX_LOG_RANGE_MS
    ) {
      throw new BadRequestException(
        'Log query range must be valid, at most 24 hours, and within 30-day retention',
      );
    }
    return { from, to };
  }

  private providerUrl(key: 'LOKI_URL' | 'PROMETHEUS_URL'): URL {
    const value = this.config.get<string>(key);
    if (!value) {
      throw new ServiceUnavailableException(
        `${key === 'LOKI_URL' ? 'Log aggregation' : 'Machine metrics'} provider is not configured`,
      );
    }
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
      url.search = '';
      url.hash = '';
      return url;
    } catch {
      throw new ServiceUnavailableException(
        `${key} provider configuration is invalid`,
      );
    }
  }

  private providerHeaders(
    tokenKey: 'LOKI_BEARER_TOKEN' | 'PROMETHEUS_BEARER_TOKEN',
    tenantKey?: 'LOKI_TENANT_ID',
  ): Record<string, string> {
    const headers: Record<string, string> = {
      accept: 'application/json',
    };
    const token = this.config.get<string>(tokenKey);
    if (token) headers.authorization = `Bearer ${token}`;
    const tenantId = tenantKey ? this.config.get<string>(tenantKey) : undefined;
    if (tenantId) headers['x-scope-orgid'] = tenantId;
    return headers;
  }

  private async request<T>(
    provider: 'loki' | 'prometheus',
    url: URL,
    headers: Record<string, string>,
  ): Promise<T> {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        this.logger.warn(
          `${provider} query failed with HTTP ${response.status}`,
        );
        throw new ServiceUnavailableException(
          `${provider} provider is unavailable`,
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn(
        `${provider} query failed (${error instanceof Error ? error.name : 'UnknownError'})`,
      );
      throw new ServiceUnavailableException(
        `${provider} provider is unavailable`,
      );
    }
  }

  private async queryPrometheusRange(
    endpoint: URL,
    query: string,
    from: Date,
    to: Date,
  ) {
    const url = new URL('api/v1/query_range', endpoint);
    url.searchParams.set('query', query);
    url.searchParams.set('start', String(from.getTime() / 1_000));
    url.searchParams.set('end', String(to.getTime() / 1_000));
    url.searchParams.set('step', String(METRIC_STEP_SECONDS));
    const response = await this.request<PrometheusResponse>(
      'prometheus',
      url,
      this.providerHeaders('PROMETHEUS_BEARER_TOKEN'),
    );
    if (
      response.status !== 'success' ||
      response.data?.resultType !== 'matrix' ||
      !Array.isArray(response.data.result)
    ) {
      throw new ServiceUnavailableException(
        'Machine metrics provider returned an unsupported response',
      );
    }
    return response.data.result.slice(0, 100).map((series) => ({
      instance: this.safeMetricLabel(series.metric?.instance),
      mountpoint: this.safeMetricLabel(series.metric?.mountpoint),
      values: (series.values ?? []).slice(-61).map(([timestamp, value]) => ({
        timestamp: new Date(timestamp * 1_000).toISOString(),
        value: this.finiteMetricValue(value),
      })),
    }));
  }

  private safeGrafanaUrl(): string | null {
    const value = this.config.get<string>('GRAFANA_URL');
    if (!value) return null;
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol)) return null;
      url.username = '';
      url.password = '';
      return url.toString();
    } catch {
      return null;
    }
  }

  private lokiTimestamp(value: string): string {
    try {
      const timestampMs = Number(BigInt(value) / 1_000_000n);
      const date = new Date(timestampMs);
      return Number.isFinite(date.getTime())
        ? date.toISOString()
        : new Date(0).toISOString();
    } catch {
      return new Date(0).toISOString();
    }
  }

  private logField(line: string, key: 'level'): string | undefined {
    try {
      const value: unknown = JSON.parse(line);
      if (typeof value !== 'object' || value === null || !(key in value)) {
        return undefined;
      }
      const field = value[key];
      return typeof field === 'string'
        ? field.slice(0, 16)
        : typeof field === 'number'
          ? String(field)
          : undefined;
    } catch {
      return undefined;
    }
  }

  private logMessage(line: string): string {
    let message = line;
    try {
      const value: unknown = JSON.parse(line);
      if (typeof value === 'object' && value !== null) {
        const record = value as Record<string, unknown>;
        const candidate = record['msg'] ?? record['message'];
        if (typeof candidate === 'string') message = candidate;
        else message = JSON.stringify(value);
      }
    } catch {
      message = line;
    }
    const redacted = maskForLogging(message);
    return (typeof redacted === 'string' ? redacted : '[REDACTED]').slice(
      0,
      2_000,
    );
  }

  private safeService(
    value: string | undefined,
  ): 'erp-api' | 'erp-worker' | 'unknown' {
    if (value === 'erp-api' || value === 'erp-worker') return value;
    return 'unknown';
  }

  private safeMetricLabel(value: string | undefined): string | null {
    if (!value) return null;
    return /^[A-Za-z0-9_.:/-]{1,120}$/.test(value) ? value : 'redacted';
  }

  private finiteMetricValue(value: string): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 100) : null;
  }
}
