/**
 * Sensitive-field masking utility for observability.
 *
 * Masks PII / secrets in logs, error payloads, and event payloads
 * before they are emitted to any external sink (Sentry, logs, metrics).
 */

const DEFAULT_SENSITIVE_KEYS = [
  'password',
  'passwordHash',
  'oldPassword',
  'newPassword',
  'confirmPassword',
  'secret',
  'clientSecret',
  'apiKey',
  'apiSecret',
  'accessToken',
  'refreshToken',
  'token',
  'authorization',
  'cookie',
  'setCookie',
  'card',
  'cardNumber',
  'ccNumber',
  'cvv',
  'cvc',
  'pan',
  'pin',
  'otp',
  'oneTimePassword',
  'refreshTokenHash',
  'sessionToken',
  'jwt',
  'privateKey',
  'email',
  'phone',
  'mobile',
  'address',
  'firstName',
  'lastName',
  'fullName',
  'tenantId',
  'userId',
  'outletId',
  'recipientId',
  'requestId',
  'correlationId',
  'sessionId',
  'jobId',
  'tenant',
  'recipient',
];

const MASK = '********';

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  return DEFAULT_SENSITIVE_KEYS.some((sensitive) => {
    const normalizedSensitive = sensitive
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    return (
      normalized === normalizedSensitive ||
      (normalizedSensitive.length >= 5 &&
        normalized.includes(normalizedSensitive))
    );
  });
}

/**
 * Recursively mask sensitive fields in a value.
 */
export function maskSensitiveFields<T>(value: T, depth = 0): unknown {
  if (depth > 10) return MASK;

  if (Array.isArray(value)) {
    return value.map((item) => maskSensitiveFields(item, depth + 1));
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactSensitiveText(value.message),
    };
  }

  if (value instanceof Date) return value.toISOString();

  if (value !== null && typeof value === 'object') {
    const plain = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(plain)) {
      if (isSensitiveKey(key)) {
        result[key] = MASK;
      } else {
        result[key] = maskSensitiveFields(plain[key], depth + 1);
      }
    }
    return result;
  }

  if (typeof value === 'string') return redactSensitiveText(value);

  return value;
}

function redactSensitiveText(value: string): string {
  return value
    .replace(/(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, `$1${MASK}@`)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, MASK)
    .replace(/\b(?:bearer|basic)\s+[A-Za-z0-9._~+/-]+=*/gi, `Bearer ${MASK}`)
    .replace(
      /\b(password|passphrase|secret|token|api[_-]?key|authorization|cookie|email|e-?mail|phone|mobile|tenant(?:[_-]?id)?|user(?:[_-]?id)?|outlet[_-]?id|recipient(?:[_-]?id)?|request[_-]?id|correlation[_-]?id|session[_-]?id|job(?:[_-]?id)?)\s*([=:])\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      (_match, key: string, separator: string) => `${key}${separator}${MASK}`,
    )
    .replace(
      /([?&](?:access_token|refresh_token|token|password|email|phone)=)[^&#\s]*/gi,
      `$1${MASK}`,
    );
}

/**
 * Convenience wrapper to mask an object for logging.
 */
export function maskForLogging(value: string): string;
export function maskForLogging<T>(value: T): unknown;
export function maskForLogging<T>(value: T): unknown {
  return maskSensitiveFields(value);
}

export const SecurityMasking = {
  mask: maskSensitiveFields,
  forLogging: maskForLogging,
};
