import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';

import { AlertingService } from './alerting.service';

describe('AlertingService', () => {
  const fetchMock = jest.spyOn(global, 'fetch');
  const secret = 'a-long-enough-secret-for-alert-signatures';
  const alertingConfig = {
    enabled: true,
    webhookUrl: 'https://alerts.example.test/hook',
    webhookAllowedHosts: ['alerts.example.test'],
    webhookSecret: secret,
    environment: 'production',
    highErrorRateThreshold: 0.05,
    highResponseTimeMs: 2_000,
    queueBacklogThreshold: 10,
    outboxStuckThreshold: 10,
  };

  function createService(alerting = alertingConfig) {
    return new AlertingService({
      get: jest.fn((key: string) =>
        key === 'observability' ? { alerting } : undefined,
      ),
    } as unknown as ConfigService);
  }

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  });

  it('sends a signed summary without raw error details', () => {
    const service = createService();
    service.recordError('inventory-service', 'database password=raw-secret');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    if (typeof options?.body !== 'string') {
      throw new Error('Expected the webhook body to be serialized JSON');
    }
    const body = options.body;
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    const payload = JSON.parse(body) as Record<string, unknown>;

    expect(options?.headers).toMatchObject({
      'x-erp-alert-signature': `sha256=${signature}`,
    });
    expect(payload).toMatchObject({
      type: 'erp.operational.alert',
      environment: 'production',
      service: 'erp-api',
      severity: 'error',
      summary: 'An operational error was recorded.',
    });
    expect(body).not.toContain('raw-secret');
    expect(body).not.toContain('database');
  });

  it('rejects webhook URLs outside the configured HTTPS host allowlist', () => {
    expect(() =>
      createService({
        ...alertingConfig,
        webhookUrl: 'https://attacker.example.test/hook',
      }),
    ).toThrow(/exact hostname allowlist/);
  });
});
