import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { maskForLogging } from "api/security-masking";

import { JobExecutionHistoryService } from "./operational/job-execution-history.service";
import { WorkerRegistryService } from "./operational/worker-registry.service";
import { PrismaModule } from "./prisma/prisma.module";
import { QueueModule } from "./queue/queue.module";
import { NotificationDispatchProcessor } from "./queues/notification-dispatch.processor";
import { ExpireReservationsProcessor } from "./queues/expire-reservations.processor";
import { RedisModule } from "./shared/redis.module";
import { SharedModule } from "./shared/shared.module";
import { NotificationEmailSender } from "./notifications/notification-email.sender";
import { NotificationDeliveryService } from "./notifications/notification-delivery.service";
import { PlatformOperationsSignalPublisher } from "./operational/platform-operations-signal.publisher";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? "info",
        base: {
          service: "erp-worker",
          environment:
            process.env.OBSERVABILITY_ENV ??
            process.env.NODE_ENV ??
            "development",
        },
        redact: {
          paths: [
            "req.headers",
            "req.url",
            "req.body",
            "req.remoteAddress",
            "req.remotePort",
            "req.id",
            "*.email",
            "*.phone",
            "*.mobile",
            "*.address",
            "*.tenantId",
            "*.userId",
            "*.outletId",
            "*.recipientId",
            "*.requestId",
            "*.correlationId",
            "*.password",
            "*.secret",
            "*.token",
            "*.apiKey",
          ],
          censor: "[REDACTED]",
        },
        hooks: {
          logMethod(args, method) {
            const message = args[1];
            method.call(
              this,
              maskForLogging(args[0]),
              typeof message === "string" ? maskForLogging(message) : message,
              ...args.slice(2).map((value) => maskForLogging(value)),
            );
          },
        },
      },
    }),
    PrismaModule,
    QueueModule,
    RedisModule,
    SharedModule,
  ],
  providers: [
    NotificationDispatchProcessor,
    NotificationEmailSender,
    NotificationDeliveryService,
    ExpireReservationsProcessor,
    WorkerRegistryService,
    JobExecutionHistoryService,
    PlatformOperationsSignalPublisher,
  ],
})
export class AppModule {}
