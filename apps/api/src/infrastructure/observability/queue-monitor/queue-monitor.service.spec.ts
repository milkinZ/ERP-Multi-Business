import { QUEUE_NAMES, type QueueName } from '../../queue/queue.constants';
import { QueueMonitorService } from './queue-monitor.service';

describe('QueueMonitorService', () => {
  const secret = 'a-secret-for-encrypting-job-references';

  function createService(overrides?: {
    queue?: Record<string, jest.Mock>;
    manualRetryFindUnique?: jest.Mock;
    manualRetryCreate?: jest.Mock;
    auditCreate?: jest.Mock;
    retry?: jest.Mock;
  }) {
    const queueNames = Object.values(QUEUE_NAMES) as QueueName[];
    const job = {
      id: 'private-job-id',
      name: 'sync-job',
      timestamp: 1_700_000_000_000,
      finishedOn: 1_700_000_005_000,
      attemptsMade: 2,
      opts: { attempts: 3 },
      data: { secret: 'private-payload' },
      failedReason: 'private error',
      getState: jest.fn().mockResolvedValue('failed'),
      retry: overrides?.retry ?? jest.fn().mockResolvedValue(undefined),
    };
    const queue = {
      getFailed: jest.fn().mockResolvedValue([job]),
      getJob: jest.fn().mockResolvedValue(job),
      ...(overrides?.queue ?? {}),
    };
    const queueService = { getQueue: jest.fn().mockReturnValue(queue) };
    const auditCreate =
      overrides?.auditCreate ?? jest.fn().mockResolvedValue({});
    const manualRetryCreate =
      overrides?.manualRetryCreate ??
      jest.fn().mockResolvedValue({ id: 'retry-action-1' });
    const transaction = {
      manualJobRetry: { create: manualRetryCreate },
      platformAuditLog: { create: auditCreate },
    };
    const prisma = {
      manualJobRetry: {
        findUnique:
          overrides?.manualRetryFindUnique ?? jest.fn().mockResolvedValue(null),
      },
      platformAuditLog: { create: auditCreate },
      $transaction: jest.fn(
        (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };
    const config = {
      get: jest.fn((key: string) =>
        key === 'JWT_SECRET' ? secret : undefined,
      ),
    };
    const service = new QueueMonitorService(
      queueService as never,
      {} as never,
      prisma as never,
      config as never,
    );
    return {
      service,
      queue,
      job,
      prisma,
      auditCreate,
      manualRetryCreate,
      queueNames,
    };
  }

  it('returns bounded failed-job metadata without exposing job payload or errors', async () => {
    const { service, queue, queueNames } = createService();

    const summaries = await service.getFailedJobSummaries();

    expect(summaries).toHaveLength(queueNames.length);
    expect(summaries[0]).toMatchObject({
      jobName: 'sync-job',
      failedAt: new Date(1_700_000_005_000),
      attemptsMade: 2,
      maxAttempts: 3,
      retryEligible: false,
    });
    expect(queue.getFailed).toHaveBeenCalledWith(0, 9);
    expect(summaries[0]).not.toHaveProperty('id');
    expect(summaries[0]).not.toHaveProperty('data');
    expect(summaries[0]).not.toHaveProperty('failedReason');
    expect(summaries[0].ref).not.toContain('private-job-id');
  });

  it('allows one audited manual retry for an exhausted idempotent expiry job', async () => {
    const retry = jest.fn().mockResolvedValue(undefined);
    const eligibleJob = {
      id: 'private-job-id',
      name: 'job',
      timestamp: 1_700_000_000_000,
      finishedOn: 1_700_000_005_000,
      attemptsMade: 5,
      opts: { attempts: 5 },
      data: { action: 'expire-reservations' },
      getState: jest.fn().mockResolvedValue('failed'),
      retry,
    };
    const { service, prisma, auditCreate } = createService({
      retry,
      queue: {
        getFailed: jest.fn().mockResolvedValue([eligibleJob]),
        getJob: jest.fn().mockResolvedValue(eligibleJob),
      },
    });

    const summaries = await service.getFailedJobSummaries();
    const summary = summaries.find(
      (item) => item.queueName === QUEUE_NAMES.INVENTORY_QUEUE,
    );
    expect(summary?.retryEligible).toBe(true);

    const result = await service.retryFailedJob(
      summary!.ref,
      'platform-operator',
      'Verified idempotent reservation expiration operation',
      'retry-request-2026-unique',
    );

    expect(result).toEqual({ status: 'queued', actionId: 'retry-action-1' });
    expect(retry).toHaveBeenCalledWith('failed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(auditCreate).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(auditCreate.mock.calls)).not.toContain(
      'private-job-id',
    );
  });

  it('rejects unsupported job types without creating a retry action', async () => {
    const { service, manualRetryCreate } = createService();
    const summaries = await service.getFailedJobSummaries();
    const summary = summaries.find(
      (item) => item.queueName === QUEUE_NAMES.INVENTORY_QUEUE,
    );

    await expect(
      service.retryFailedJob(
        summary!.ref,
        'platform-operator',
        'Retry this job after operator review',
        'retry-request-2026-unique',
      ),
    ).rejects.toThrow('not eligible');
    expect(manualRetryCreate).not.toHaveBeenCalled();
  });
});
