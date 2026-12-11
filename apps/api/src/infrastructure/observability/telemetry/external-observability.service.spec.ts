import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ExternalObservabilityService } from './external-observability.service';

describe('ExternalObservabilityService', () => {
  const fetchMock = jest.spyOn(global, 'fetch');

  function createService(values: Record<string, string>) {
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'observability.environment')
          return values.OBSERVABILITY_ENV;
        return values[key];
      }),
    } as unknown as ConfigService;
    return new ExternalObservabilityService(config);
  }

  function toUrl(input: RequestInfo | URL): URL {
    if (input instanceof URL) return input;
    if (input instanceof Request) return new URL(input.url);
    return new URL(input);
  }

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-21T12:00:00.000Z'));
    fetchMock.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('queries bounded Loki logs and redacts personally identifying text', async () => {
    const service = createService({
      LOKI_URL: 'https://logs.example.test',
      LOKI_BEARER_TOKEN: 'loki-secret',
      OBSERVABILITY_ENV: 'production',
    });
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'success',
          data: {
            resultType: 'streams',
            result: [
              {
                stream: { service: 'erp-worker' },
                values: [
                  [
                    '1795262400000000000',
                    '{"level":"info","msg":"failed for user@example.test token=secret-value"}',
                  ],
                ],
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const result = await service.getLogs({ limit: 500 });
    const [url, options] = fetchMock.mock.calls[0];
    const requestUrl = toUrl(url);

    expect(requestUrl.pathname).toBe('/loki/api/v1/query_range');
    expect(requestUrl.searchParams.get('limit')).toBe('100');
    expect(requestUrl.searchParams.get('query')).toContain(
      'environment="production"',
    );
    expect(options?.headers).toMatchObject({
      authorization: 'Bearer loki-secret',
    });
    expect(result.entries).toEqual([
      expect.objectContaining({
        service: 'erp-worker',
        environment: 'production',
        message: 'failed for ******** token=********',
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain('user@example.test');
    expect(JSON.stringify(result)).not.toContain('secret-value');
  });

  it('rejects invalid ranges before querying the provider', async () => {
    const service = createService({ LOKI_URL: 'https://logs.example.test' });

    await expect(
      service.getLogs({
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-03T00:00:00.000Z',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses only fixed Prometheus expressions and returns bounded machine samples', async () => {
    const sampleTimestamp = Date.parse('2026-11-21T12:00:00.000Z') / 1_000;
    const service = createService({
      PROMETHEUS_URL: 'https://metrics.example.test',
      PROMETHEUS_BEARER_TOKEN: 'prom-secret',
      GRAFANA_URL: 'https://grafana.example.test',
      OBSERVABILITY_ENV: 'production',
    });
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            status: 'success',
            data: {
              resultType: 'matrix',
              result: [
                {
                  metric: { instance: 'node-1' },
                  values: [[sampleTimestamp, '24.5']],
                },
              ],
            },
          }),
          { status: 200 },
        ),
      ),
    );

    const result = await service.getMachineMetrics();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      toUrl(fetchMock.mock.calls[0][0]).searchParams.get('query'),
    ).toContain('node_cpu_seconds_total');
    expect(
      toUrl(fetchMock.mock.calls[0][0]).searchParams.get('query'),
    ).toContain('environment="production"');
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      authorization: 'Bearer prom-secret',
    });
    expect(result.metrics.cpuUsagePercent).toEqual([
      {
        instance: 'node-1',
        mountpoint: null,
        values: [
          {
            timestamp: '2026-11-21T12:00:00.000Z',
            value: 24.5,
          },
        ],
      },
    ]);
  });
});
