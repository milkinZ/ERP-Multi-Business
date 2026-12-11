import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().optional(),

    // Required for all environments (including test) per Phase 1 strict validation.
    DATABASE_URL: z.string().min(1),

    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN_ACCESS: z.string().optional(),

    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_SECURE: z.enum(['true', 'false']).optional(),
    EMAIL_FROM: z.string().email().optional(),
    WEB_BASE_URL: z.string().url().default('http://localhost:3000'),

    PLATFORM_OIDC_ISSUER: z.string().url().optional(),
    PLATFORM_OIDC_CLIENT_ID: z.string().min(1).optional(),
    PLATFORM_OIDC_CLIENT_SECRET: z.string().min(1).optional(),
    PLATFORM_OIDC_CALLBACK_URL: z.string().url().optional(),
    PLATFORM_OIDC_FRONTEND_CALLBACK_URL: z.string().url().optional(),
    PLATFORM_OIDC_STATE_HMAC_SECRET: z.string().min(32).optional(),
    PLATFORM_OIDC_ALLOWED_ACR_VALUES: z.string().min(1).optional(),

    CORS_ORIGIN: z.string().default('http://localhost:3000'),

    APP_VERSION: z.string().default('1'),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    // Xendit payment provider boundary (optional until the provider is configured)
    XENDIT_API_KEY: z.string().optional(),
    XENDIT_API_BASE_URL: z.string().url().optional(),
    XENDIT_RETURN_BASE_URL: z.string().url().optional(),
    XENDIT_WEBHOOK_TOKEN: z.string().optional(),
    XENDIT_TOKEN_ENCRYPTION_KEYS: z.string().optional(),
    XENDIT_TOKEN_ENCRYPTION_ACTIVE_KEY_VERSION: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,32}$/)
      .optional(),

    // Observability (optional, non-blocking)
    METRICS_ENABLED: z.enum(['true', 'false']).default('true'),
    METRICS_PATH: z.string().default('/metrics'),
    METRICS_BEARER_TOKEN: z.string().min(1).optional(),

    TRACE_ENABLED: z.enum(['true', 'false']).default('false'),
    TRACE_SAMPLING_RATE: z.coerce.number().min(0).max(1).optional(),
    TRACE_EXPORTER: z.string().default('console'),

    SENTRY_DSN: z.string().optional(),
    SENTRY_ENVIRONMENT: z.string().optional(),
    SENTRY_RELEASE: z.string().optional(),

    ALERTING_ENABLED: z.enum(['true', 'false']).default('false'),
    ALERT_WEBHOOK_URL: z.string().optional(),
    ALERT_WEBHOOK_ALLOWED_HOSTS: z.string().optional(),
    ALERT_WEBHOOK_HMAC_SECRET: z.string().min(32).optional(),
    ALERT_HIGH_ERROR_RATE_THRESHOLD: z.coerce.number().optional(),
    ALERT_HIGH_RESPONSE_TIME_MS: z.coerce.number().optional(),
    ALERT_QUEUE_BACKLOG_THRESHOLD: z.coerce.number().optional(),
    ALERT_OUTBOX_STUCK_THRESHOLD: z.coerce.number().optional(),

    OBSERVABILITY_ENV: z
      .string()
      .regex(/^[A-Za-z0-9_.-]{1,64}$/)
      .optional(),
    LOKI_URL: z.string().url().optional(),
    LOKI_BEARER_TOKEN: z.string().min(1).optional(),
    LOKI_TENANT_ID: z.string().min(1).optional(),
    PROMETHEUS_URL: z.string().url().optional(),
    PROMETHEUS_BEARER_TOKEN: z.string().min(1).optional(),
    GRAFANA_URL: z.string().url().optional(),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production') {
      for (const key of [
        'LOKI_URL',
        'PROMETHEUS_URL',
        'GRAFANA_URL',
      ] as const) {
        const value = env[key];
        if (!value) continue;
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${key} must use HTTPS and must not contain URL credentials in production.`,
            path: [key],
          });
        }
      }
    }

    if (env.ALERTING_ENABLED === 'true') {
      let webhookUrl: URL | undefined;
      try {
        webhookUrl = env.ALERT_WEBHOOK_URL
          ? new URL(env.ALERT_WEBHOOK_URL)
          : undefined;
      } catch {
        webhookUrl = undefined;
      }

      const allowedHosts = (env.ALERT_WEBHOOK_ALLOWED_HOSTS ?? '')
        .split(',')
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean);
      if (
        !webhookUrl ||
        webhookUrl.protocol !== 'https:' ||
        webhookUrl.username ||
        webhookUrl.password ||
        !allowedHosts.includes(webhookUrl.hostname.toLowerCase())
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Enabled alerting requires an HTTPS webhook URL whose exact hostname is in ALERT_WEBHOOK_ALLOWED_HOSTS.',
          path: ['ALERT_WEBHOOK_URL'],
        });
      }
      if (!env.ALERT_WEBHOOK_HMAC_SECRET) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'ALERT_WEBHOOK_HMAC_SECRET is required when external alerting is enabled.',
          path: ['ALERT_WEBHOOK_HMAC_SECRET'],
        });
      }
    }

    if (
      Boolean(env.XENDIT_TOKEN_ENCRYPTION_KEYS) !==
      Boolean(env.XENDIT_TOKEN_ENCRYPTION_ACTIVE_KEY_VERSION)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'XENDIT_TOKEN_ENCRYPTION_KEYS and XENDIT_TOKEN_ENCRYPTION_ACTIVE_KEY_VERSION must be configured together.',
        path: ['XENDIT_TOKEN_ENCRYPTION_KEYS'],
      });
    }

    if (env.XENDIT_TOKEN_ENCRYPTION_KEYS) {
      let keyRing: unknown;
      try {
        keyRing = JSON.parse(env.XENDIT_TOKEN_ENCRYPTION_KEYS);
      } catch {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'XENDIT_TOKEN_ENCRYPTION_KEYS must be a JSON key map.',
          path: ['XENDIT_TOKEN_ENCRYPTION_KEYS'],
        });
      }

      if (keyRing && typeof keyRing === 'object' && !Array.isArray(keyRing)) {
        const entries = Object.entries(keyRing);
        const activeVersion = env.XENDIT_TOKEN_ENCRYPTION_ACTIVE_KEY_VERSION;
        if (
          entries.length === 0 ||
          !activeVersion ||
          !Object.hasOwn(keyRing, activeVersion) ||
          entries.some(([version, encoded]) => {
            if (
              !/^[A-Za-z0-9_-]{1,32}$/.test(version) ||
              typeof encoded !== 'string'
            ) {
              return true;
            }
            const decoded = Buffer.from(encoded, 'base64');
            return (
              decoded.length !== 32 ||
              decoded.toString('base64').replace(/=+$/, '') !==
                encoded.replace(/=+$/, '')
            );
          })
        ) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              'XENDIT_TOKEN_ENCRYPTION_KEYS must map key versions to 32-byte base64 keys and include the active version.',
            path: ['XENDIT_TOKEN_ENCRYPTION_KEYS'],
          });
        }
      } else {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'XENDIT_TOKEN_ENCRYPTION_KEYS must be a JSON key map.',
          path: ['XENDIT_TOKEN_ENCRYPTION_KEYS'],
        });
      }
    }

    if (env.NODE_ENV === 'production') {
      for (const key of ['SMTP_HOST', 'SMTP_PORT', 'EMAIL_FROM'] as const) {
        if (!env[key]) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${key} must be configured in production.`,
            path: [key],
          });
        }
      }
    }

    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SMTP_USER and SMTP_PASSWORD must be configured together.',
        path: ['SMTP_USER'],
      });
    }

    if (env.NODE_ENV === 'production') {
      let databaseUrl: URL | undefined;
      try {
        databaseUrl = new URL(env.DATABASE_URL);
      } catch {
        databaseUrl = undefined;
      }

      if (
        !databaseUrl ||
        !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
        databaseUrl.pathname !== '/cafe_os'
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'Production DATABASE_URL must target PostgreSQL database cafe_os.',
          path: ['DATABASE_URL'],
        });
      }
    }

    const oidcSettings = [
      env.PLATFORM_OIDC_ISSUER,
      env.PLATFORM_OIDC_CLIENT_ID,
      env.PLATFORM_OIDC_CLIENT_SECRET,
      env.PLATFORM_OIDC_CALLBACK_URL,
      env.PLATFORM_OIDC_FRONTEND_CALLBACK_URL,
      env.PLATFORM_OIDC_STATE_HMAC_SECRET,
      env.PLATFORM_OIDC_ALLOWED_ACR_VALUES,
    ];
    const configuredSettings = oidcSettings.filter(Boolean).length;

    if (configuredSettings > 0 && configuredSettings !== oidcSettings.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Platform OIDC settings must be configured together.',
        path: ['PLATFORM_OIDC_ISSUER'],
      });
    }

    if (
      env.NODE_ENV === 'production' &&
      configuredSettings !== oidcSettings.length
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Platform OIDC must be fully configured in production.',
        path: ['PLATFORM_OIDC_ISSUER'],
      });
    }

    if (configuredSettings === oidcSettings.length) {
      for (const key of [
        'PLATFORM_OIDC_ISSUER',
        'PLATFORM_OIDC_CALLBACK_URL',
        'PLATFORM_OIDC_FRONTEND_CALLBACK_URL',
      ] as const) {
        const value = env[key];
        if (
          env.NODE_ENV === 'production' &&
          value &&
          !value.startsWith('https://')
        ) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${key} must use HTTPS in production.`,
            path: [key],
          });
        }
      }

      const acrValues = env.PLATFORM_OIDC_ALLOWED_ACR_VALUES?.split(',').map(
        (value) => value.trim(),
      );
      if (!acrValues?.length || acrValues.some((value) => value.length === 0)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At least one non-empty platform MFA ACR value is required.',
          path: ['PLATFORM_OIDC_ALLOWED_ACR_VALUES'],
        });
      }

      if (env.PLATFORM_OIDC_STATE_HMAC_SECRET === env.JWT_SECRET) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            'PLATFORM_OIDC_STATE_HMAC_SECRET must be distinct from JWT_SECRET.',
          path: ['PLATFORM_OIDC_STATE_HMAC_SECRET'],
        });
      }

      if (env.NODE_ENV === 'production' && env.PLATFORM_OIDC_ISSUER) {
        const issuerUrl = new URL(env.PLATFORM_OIDC_ISSUER);
        const issuerPath = issuerUrl.pathname.replace(/\/+$/, '');
        if (
          issuerUrl.search ||
          issuerUrl.hash ||
          !/(?:^|\/)realms\/[^/]+$/.test(issuerPath)
        ) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              'PLATFORM_OIDC_ISSUER must be a Keycloak realm URL ending in /realms/<realm>.',
            path: ['PLATFORM_OIDC_ISSUER'],
          });
        }
      }
    }
  });

export type EnvVars = z.infer<typeof envSchema>;

export function validateEnv(env: Record<string, unknown>): EnvVars {
  return envSchema.parse(env);
}
