import {
  Controller,
  Get,
  Header,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController, ApiOkResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import type { Request } from 'express';

import { MetricsService } from './metrics.service';

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get()
  @Header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOkResponse({ description: 'Prometheus metrics in text format' })
  async getMetrics(@Req() req: Request, @Res() res: Response) {
    if (!this.metricsService.isScrapeAuthorized(req.header('authorization'))) {
      throw new UnauthorizedException();
    }
    const body = await this.metricsService.getMetrics();
    res.setHeader('Content-Type', this.metricsService.getContentType());
    res.send(body);
  }
}
