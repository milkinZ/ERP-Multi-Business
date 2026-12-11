import { PlatformAdminRole, PrismaClient } from '@prisma/client';

import { assertSafeIntegrationEnvironment } from '../../../test/integration-environment';
import { QUEUE_NAMES } from '../../queue/queue.constants';
import { QueueMonitorService } from './queue-monitor.service';

assertSafeIntegrationEnvironment();

const prisma = new PrismaClient();
const runId = `${process.pid}-${Date.now()}`;
const actorId = 'it-queue-retry-actor';
const actorIssuer = 'https://integration.example.test';
const idempotencyKey = `queue-retry-${runId}`;
const safeReason = 'Operator verified idempotent reservation expiration';

describe('manual queue retry integration', () => {
  const retry = jest.fn().mockResolvedValue(undefined);
  const job = {
    id: `it-expire-reservations-${runId}`,
    name: 'job',
    timestamp: Date.now() - 10_000,
    finishedOn: Date.now(),
    attemptsMade: 5,
    opts: { attempts: 5 },
    data: { action: 'expire-reservations' },
    getState: jest.fn().mockResolvedValue('failed'),
    retry,
  };
  const queue = {
    getFailed: jest.fn().mockResolvedValue([job]),
    getJob: jest.fn().mockResolvedValue(job),
  };
  const queueService = {
    getQueue: jest.fn().mockReturnValue(queue),
  };
  const service = new QueueMonitorService(
    queueService as never,
    {} as never,
    prisma as never,
    {
      get: (key: string) =>
        key === 'JWT_SECRET' ? 'integration-job-reference-secret' : undefined,
    } as never,
  );

  beforeAll(async () => {
    await prisma.platformIdentity.upsert({
      where: { id: actorId },
      update: {},
      create: {
        id: actorId,
        issuer: actorIssuer,
        subject: actorId,
        role: PlatformAdminRole.READ_ONLY,
      },
    });
  });

  afterAll(async () => {
    await prisma.manualJobRetry.deleteMany({
      where: { bullmqJobId: { startsWith: 'it-expire-reservations-' } },
    });
    await prisma.$disconnect();
  });

  it('audits a single retry, enforces idempotency, and enforces one retry per job', async () => {
    const jobs = await service.getFailedJobSummaries();
    const summary = jobs.find(
      (item) => item.queueName === QUEUE_NAMES.INVENTORY_QUEUE,
    );
    expect(summary?.retryEligible).toBe(true);

    const result = await service.retryFailedJob(
      summary!.ref,
      actorId,
      safeReason,
      idempotencyKey,
    );
    expect(result).toMatchObject({ status: 'queued' });
    await expect(
      service.retryFailedJob(summary!.ref, actorId, safeReason, idempotencyKey),
    ).resolves.toMatchObject({ status: 'already-requested' });
    await expect(
      service.retryFailedJob(
        summary!.ref,
        actorId,
        safeReason,
        `${idempotencyKey}-second`,
      ),
    ).rejects.toThrow('already received a manual retry');

    expect(retry).toHaveBeenCalledTimes(1);
    const actions = await prisma.manualJobRetry.findMany({
      where: { actorPlatformIdentityId: actorId },
    });
    const audit = await prisma.platformAuditLog.findMany({
      where: {
        actorPlatformIdentityId: actorId,
        resourceType: 'QUEUE_JOB_RETRY',
        resourceId: result.actionId,
      },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions).toHaveLength(1);
    expect(audit.map((entry) => entry.outcome)).toEqual([
      'REQUESTED',
      'SUCCESS',
    ]);
    expect(JSON.stringify(audit)).not.toContain(job.id);
  });
});
