CREATE TABLE "ManualJobRetry" (
    "id" TEXT NOT NULL,
    "queueName" VARCHAR(64) NOT NULL,
    "bullmqJobId" VARCHAR(200) NOT NULL,
    "actorPlatformIdentityId" VARCHAR(200) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "idempotencyKey" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManualJobRetry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ManualJobRetry_queueName_bullmqJobId_key"
    ON "ManualJobRetry"("queueName", "bullmqJobId");
CREATE UNIQUE INDEX "ManualJobRetry_actorPlatformIdentityId_idempotencyKey_key"
    ON "ManualJobRetry"("actorPlatformIdentityId", "idempotencyKey");
CREATE INDEX "ManualJobRetry_createdAt_idx"
    ON "ManualJobRetry"("createdAt");
