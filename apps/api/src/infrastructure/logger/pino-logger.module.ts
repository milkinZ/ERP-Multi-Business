import { Module } from '@nestjs/common';
import { LoggerModule as NestLoggerModule } from 'nestjs-pino';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { maskForLogging } from '../observability/security-masking';

@Module({
  imports: [
    ConfigModule,
    NestLoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const level = config.get<string>('LOG_LEVEL') ?? 'info';
        const environment =
          config.get<string>('observability.environment') ??
          config.get<string>('OBSERVABILITY_ENV') ??
          config.get<string>('NODE_ENV') ??
          process.env.NODE_ENV ??
          'development';

        return {
          pinoHttp: {
            level,
            base: {
              service: 'erp-api',
              environment,
            },
            redact: {
              paths: [
                'req.headers',
                'req.url',
                'req.body',
                'req.remoteAddress',
                'req.remotePort',
                'req.id',
                '*.email',
                '*.phone',
                '*.mobile',
                '*.address',
                '*.tenantId',
                '*.userId',
                '*.outletId',
                '*.recipientId',
                '*.requestId',
                '*.correlationId',
                '*.password',
                '*.secret',
                '*.token',
                '*.apiKey',
              ],
              censor: '[REDACTED]',
            },
            hooks: {
              logMethod(args, method) {
                const message = args[1];
                method.call(
                  this,
                  maskForLogging(args[0]),
                  typeof message === 'string'
                    ? maskForLogging(message)
                    : message,
                  ...args.slice(2).map((value) => maskForLogging(value)),
                );
              },
            },
            // genReqId: () => randomUUID(),
            transport:
              process.env.NODE_ENV !== 'production'
                ? {
                    target: 'pino-pretty',
                    options: {
                      colorize: true,
                    },
                  }
                : undefined,
            customProps: () => {
              return {
                service: 'erp-api',
                environment,
              };
            },
          },
        };
      },
    }),
  ],
  exports: [],
})
export class LoggerModule {}
