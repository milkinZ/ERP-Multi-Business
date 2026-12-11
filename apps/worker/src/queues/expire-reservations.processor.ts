import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Worker } from "bullmq";
import { PrismaService } from "../shared/prisma.service";

import { QueueService } from "../queue/queue.service";
import { QUEUE_NAMES, type QueueName } from "../queue/queue.constants";
import { RedisService } from "../shared/redis.service";
import { wrapProcessor } from "../observability/worker-instrumentation";

const QUEUE_NAME: QueueName = QUEUE_NAMES.INVENTORY_QUEUE;

@Injectable()
export class ExpireReservationsProcessor implements OnModuleDestroy {
  private readonly logger = new Logger(ExpireReservationsProcessor.name);
  private readonly worker: Worker;
  constructor(
    private readonly queueService: QueueService,
    private readonly prismaService: PrismaService,
  ) {
    // Worker will fetch the job from the INVENTORY_QUEUE and run the processor

    this.worker = new Worker(
      QUEUE_NAME,
      wrapProcessor("expire-reservations", async () => {
        this.logger.log("Expire reservations job started");

        const cutoffDate = new Date(Date.now() - 1000 * 60 * 60 * 24);

        // Load through the API package so typechecking and runtime use explicit entry points.
        const { ReservationRepository } =
          await import("api/reservation.repository");

        const repo = new ReservationRepository(this.prismaService);

        try {
          const count = await repo.expireReservations(cutoffDate);
          this.logger.log(
            `Expire reservations job completed: expired=${count}`,
          );
        } catch (err) {
          this.logger.error(
            `Expire reservations job failed (${err instanceof Error ? err.name : "UnknownError"})`,
          );
          throw err;
        }
      }),
      { connection: new RedisService().getConnectionOptions() },
    );
  }

  async onModuleDestroy() {
    await this.worker.close();
  }
}
