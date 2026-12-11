import {
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
  Body,
} from '@nestjs/common';

import { PlatformJwtAuthGuard } from '../../../modules/auth/platform-jwt-auth.guard';
import { PermissionGuard } from '../../../modules/rbac/permission.guard';
import { PERMISSIONS } from '../../../modules/rbac/permissions';
import { Permissions } from '../../../common/decorator/permissions.decorator';
import { OperationalTelemetryQueryDto } from './dto/operational-telemetry-query.dto';
import { OperationalTelemetryService } from './operational-telemetry.service';
import { PlatformSchedulerExecutionService } from '../../scheduler/platform-scheduler-execution.service';
import { PlatformSchedulerExecutionQueryDto } from '../../scheduler/platform-scheduler-execution-query.dto';
import { QueueMonitorService } from '../queue-monitor/queue-monitor.service';
import { ExternalObservabilityService } from './external-observability.service';
import { CurrentUser } from '../../../common/decorator/current-user.decorator';
import type { PlatformJwtUser } from '../../../common/interfaces/jwt-user.interface';
import { FailedJobRetryDto } from './dto/failed-job-retry.dto';

@Controller('super-admin/operational')
@UseGuards(PlatformJwtAuthGuard, PermissionGuard)
export class OperationalTelemetryController {
  constructor(
    private readonly telemetry: OperationalTelemetryService,
    private readonly schedulerExecutions: PlatformSchedulerExecutionService,
    private readonly queueMonitor: QueueMonitorService,
    private readonly externalObservability: ExternalObservabilityService,
  ) {}

  @Get('telemetry')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getTelemetry(@Query() query: OperationalTelemetryQueryDto) {
    return this.telemetry.getHistoricalTelemetry(query);
  }

  @Get('scheduler-runs')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getSchedulerRuns(@Query() query: PlatformSchedulerExecutionQueryDto) {
    return this.schedulerExecutions.list(query);
  }

  @Get('failed-jobs')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getFailedJobs() {
    return this.queueMonitor.getFailedJobSummaries();
  }

  @Post('failed-jobs/:reference/retry')
  @Permissions(PERMISSIONS.SUPER_ADMIN_MANAGE_SYSTEM)
  retryFailedJob(
    @CurrentUser() user: PlatformJwtUser,
    @Param('reference') reference: string,
    @Body() dto: FailedJobRetryDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.queueMonitor.retryFailedJob(
      reference,
      user.platformIdentityId,
      dto.reason,
      idempotencyKey ?? '',
    );
  }

  @Get('logs')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getLogs(@Query() query: OperationalTelemetryQueryDto) {
    return this.externalObservability.getLogs({
      from: query.from,
      to: query.to,
      limit: query.take,
      search: query.search,
    });
  }

  @Get('machine-metrics')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getMachineMetrics() {
    return this.externalObservability.getMachineMetrics();
  }

  @Get('providers')
  @Permissions(PERMISSIONS.SUPER_ADMIN_READ)
  getProviderStatus() {
    return this.externalObservability.getProviderStatus();
  }
}
