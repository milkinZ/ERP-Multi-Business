import { ConfigService } from '@nestjs/config';

import { MetricsService } from './metrics.service';

describe('MetricsService scrape authorization', () => {
  it('requires a constant-time bearer credential when configured', () => {
    const config = {
      get: jest.fn((key: string) => {
        if (key === 'observability') {
          return {
            environment: 'test',
            metrics: { enabled: false, path: '/metrics' },
          };
        }
        if (key === 'METRICS_BEARER_TOKEN') return 'scrape-secret';
        return undefined;
      }),
    } as unknown as ConfigService;
    const service = new MetricsService(config);

    expect(service.isScrapeAuthorized(undefined)).toBe(false);
    expect(service.isScrapeAuthorized('Basic scrape-secret')).toBe(false);
    expect(service.isScrapeAuthorized('Bearer wrong-secret')).toBe(false);
    expect(service.isScrapeAuthorized('Bearer scrape-secret')).toBe(true);

    service.onModuleDestroy();
  });
});
