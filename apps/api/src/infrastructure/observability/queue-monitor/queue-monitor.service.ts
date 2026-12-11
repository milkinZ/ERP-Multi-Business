import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';

import { QueueService } from '../../queue/queue.service';
import { QUEUE_NAMES, type QueueName } from '../../queue/queue.constants';

import { MetricsService } from '../metrics/metrics.service';
import { PrismaService } from '../../../core/database/prisma.service';
import { maskForLogging } from '../security-masking';

export type QueueSnapshot = {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
};

export type FailedJobSummary = {
  ref: string;
  queueName: QueueName;
  jobName: string;
  failedAt: Date;
  attemptsMade: number;
  maxAttempts: number;
  retryEligible: boolean;
};

const FAILED_JOBS_PER_QUEUE = 10;
const MAX_FAILED_JOB_SUMMARIES = 50;
const JOB_REFERENCE_TTL_MS = 15 * 60 * 1_000;

type FailedJobReference = {
  queueName: QueueName;
  jobId: string;
  expiresAt: number;
};

/**
 * Queue-monitoring service.
 *
 * Reads BullMQ queue statistics and feeds them to Prometheus metrics.
 * Used by the Super Admin queue-monitor endpoints.
 */
@Injectable()
export class QueueMonitorService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueMonitorService.name);

  constructor(
    private readonly queueService: QueueService,
    private readonly metrics: MetricsService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async getQueueSnapshots(): Promise<QueueSnapshot[]> {
    const snapshots: QueueSnapshot[] = [];
    const queueNames = Object.values(QUEUE_NAMES) as QueueName[];

    for (const name of queueNames) {
      try {
        const queue = this.queueService.getQueue(name);
        snapshots.push(await this.snapshot(name, queue));
      } catch (err) {
        const errorName = err instanceof Error ? err.name : 'UnknownError';
        this.logger.warn(`Failed to snapshot queue ${name} (${errorName})`);
      }
    }

    return snapshots;
  }

  async getQueueSnapshot(name: QueueName): Promise<QueueSnapshot | null> {
    try {
      const queue = this.queueService.getQueue(name);
      return await this.snapshot(name, queue);
    } catch (err) {
      const errorName = err instanceof Error ? err.name : 'UnknownError';
      this.logger.warn(`Failed to snapshot queue ${name} (${errorName})`);
      return null;
    }
  }

  async getFailedJobSummaries(): Promise<FailedJobSummary[]> {
    const queueNames = Object.values(QUEUE_NAMES) as QueueName[];
    const perQueue = await Promise.all(
      queueNames.map(async (queueName) => {
        const queue = this.queueService.getQueue(queueName);
        const jobs = await queue.getFailed(0, FAILED_JOBS_PER_QUEUE - 1);
        return jobs.map((job) => ({
          ref: this.encryptJobReference(queueName, job.id ?? ''),
          queueName,
          jobName: this.safeJobName(job.name),
          failedAt: new Date(job.finishedOn ?? job.timestamp),
          attemptsMade: Math.max(0, job.attemptsMade),
          maxAttempts: Math.max(1, Number(job.opts.attempts ?? 1)),
          retryEligible:
            this.isEligibleForManualRetry(queueName, job) &&
            job.attemptsMade >= Number(job.opts.attempts ?? 1),
        }));
      }),
    );

    return perQueue
      .flat()
      .sort((left, right) => right.failedAt.getTime() - left.failedAt.getTime())
      .slice(0, MAX_FAILED_JOB_SUMMARIES);
  }

  async retryFailedJob(
    reference: string,
    actorPlatformIdentityId: string,
    reason: string,
    idempotencyKey: string,
  ) {
    const ref = this.decryptJobReference(reference);
    if (!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      throw new BadRequestException('A valid idempotency key is required');
    }

    const existing = await this.prisma.manualJobRetry.findUnique({
      where: {
        actorPlatformIdentityId_idempotencyKey: {
          actorPlatformIdentityId,
          idempotencyKey,
        },
      },
    });
    if (existing) {
      if (
        existing.queueName === ref.queueName &&
        existing.bullmqJobId === ref.jobId
      ) {
        return { status: 'already-requested', actionId: existing.id };
      }
      throw new ConflictException('Idempotency key has already been used');
    }

    const queue = this.queueService.getQueue(ref.queueName);
    const job = await queue.getJob(ref.jobId);
    if (!job || (await job.getState()) !== 'failed') {
      throw new NotFoundException('Failed job was not found');
    }
    if (
      !this.isEligibleForManualRetry(ref.queueName, job) ||
      job.attemptsMade < Number(job.opts.attempts ?? 1)
    ) {
      throw new ConflictException(
        'This job type is not eligible for manual retry',
      );
    }
    const safeReason = this.sanitizeReason(reason);

    let action: { id: string };
    try {
      action = await this.prisma.$transaction(async (transaction) => {
        const record = await transaction.manualJobRetry.create({
          data: {
            queueName: ref.queueName,
            bullmqJobId: ref.jobId,
            actorPlatformIdentityId,
            reason: safeReason,
            idempotencyKey,
          },
          select: { id: true },
        });
        await transaction.platformAuditLog.create({
          data: {
            actorPlatformIdentityId,
            action: 'QUEUE_JOB_MANUAL_RETRY_REQUESTED',
            resourceType: 'QUEUE_JOB_RETRY',
            resourceId: record.id,
            metadata: {
              queueName: ref.queueName,
              jobName: this.safeJobName(job.name),
              reason: safeReason,
            },
            outcome: 'REQUESTED',
          },
        });
        return record;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.manualJobRetry.findUnique({
          where: {
            actorPlatformIdentityId_idempotencyKey: {
              actorPlatformIdentityId,
              idempotencyKey,
            },
          },
        });
        if (
          duplicate?.queueName === ref.queueName &&
          duplicate.bullmqJobId === ref.jobId
        ) {
          return { status: 'already-requested', actionId: duplicate.id };
        }
        throw new ConflictException(
          'This job has already received a manual retry or the idempotency key was already used',
        );
      }
      throw error;
    }

    try {
      await job.retry('failed');
    } catch (error) {
      await this.writeRetryAudit(
        actorPlatformIdentityId,
        action.id,
        ref.queueName,
        'FAILED',
        safeReason,
      );
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      this.logger.warn(`Manual queue retry failed (${errorName})`);
      throw new ConflictException(
        'The job could not be moved from failed state; its manual retry is consumed',
      );
    }

    await this.writeRetryAudit(
      actorPlatformIdentityId,
      action.id,
      ref.queueName,
      'SUCCESS',
      safeReason,
    );
    return { status: 'queued', actionId: action.id };
  }

  private safeJobName(name: string | undefined): string {
    const safeName = name?.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 80);
    return safeName || 'unknown';
  }

  private isEligibleForManualRetry(
    queueName: QueueName,
    job: { name: string; data: unknown },
  ): boolean {
    if (queueName !== QUEUE_NAMES.INVENTORY_QUEUE || job.name !== 'job') {
      return false;
    }
    if (typeof job.data !== 'object' || job.data === null) return false;
    const payload = job.data as Record<string, unknown>;
    return (
      payload.action === 'expire-reservations' &&
      Object.keys(payload).length === 1
    );
  }

  private encryptJobReference(queueName: QueueName, jobId: string): string {
    const secret = this.config.get<string>('JWT_SECRET');
    if (!secret || !jobId) {
      throw new ServiceUnavailableException(
        'Secure job references are not configured',
      );
    }
    const key = createHash('sha256')
      .update('erp-dlq-job-reference-v1')
      .update(secret)
      .digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const payload: FailedJobReference = {
      queueName,
      jobId,
      expiresAt: Date.now() + JOB_REFERENCE_TTL_MS,
    };
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
    ]);
    return [
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      encrypted.toString('base64url'),
    ].join('.');
  }

  private decryptJobReference(reference: string): FailedJobReference {
    try {
      if (reference.length > 1_024) throw new Error();
      const [ivValue, tagValue, encryptedValue, ...rest] = reference.split('.');
      if (!ivValue || !tagValue || !encryptedValue || rest.length > 0) {
        throw new Error();
      }
      const secret = this.config.get<string>('JWT_SECRET');
      if (!secret) throw new Error();
      const key = createHash('sha256')
        .update('erp-dlq-job-reference-v1')
        .update(secret)
        .digest();
      const decipher = createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(ivValue, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encryptedValue, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
      const ref = JSON.parse(decrypted) as FailedJobReference;
      if (
        !Object.values(QUEUE_NAMES).includes(ref.queueName) ||
        typeof ref.jobId !== 'string' ||
        ref.jobId.length === 0 ||
        typeof ref.expiresAt !== 'number' ||
        ref.expiresAt <= Date.now()
      ) {
        throw new Error();
      }
      return ref;
    } catch {
      throw new BadRequestException('Invalid or expired job reference');
    }
  }

  private sanitizeReason(reason: string): string {
    const masked = maskForLogging(reason.trim());
    if (typeof masked !== 'string' || masked.length < 5) {
      throw new BadRequestException(
        'A retry reason of at least five characters is required',
      );
    }
    return masked.slice(0, 500);
  }

  private async writeRetryAudit(
    actorPlatformIdentityId: string,
    actionId: string,
    queueName: QueueName,
    outcome: 'SUCCESS' | 'FAILED',
    reason: string,
  ) {
    await this.prisma.platformAuditLog.create({
      data: {
        actorPlatformIdentityId,
        action: 'QUEUE_JOB_MANUAL_RETRY_COMPLETED',
        resourceType: 'QUEUE_JOB_RETRY',
        resourceId: actionId,
        metadata: { queueName, reason },
        outcome,
      },
    });
  }

  private async snapshot(
    name: QueueName,
    queue: Queue,
  ): Promise<QueueSnapshot> {
    const waiting = await queue.getWaitingCount();
    const active = await queue.getActiveCount();
    const delayed = await queue.getDelayedCount();
    const failed = await queue.getFailedCount();
    const completed = await queue.getCompletedCount();

    // Feed metrics.
    this.metrics.queueJobsWaiting.set({ queue: name }, waiting);
    this.metrics.queueJobsActive.set({ queue: name }, active);
    this.metrics.queueJobsDelayed.set({ queue: name }, delayed);

    return {
      name,
      waiting,
      active,
      delayed,
      failed,
      completed,
    };
  }

  onModuleDestroy() {
    // Queues are owned by QueueService; nothing to close here.
  }
}
