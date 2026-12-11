import { maskForLogging, maskSensitiveFields } from './security-masking';

describe('security masking', () => {
  it('redacts nested credentials, personal information, and identifiers', () => {
    const result = maskSensitiveFields({
      user: {
        email: 'person@example.test',
        accessToken: 'top-secret',
        tenantId: 'tenant-123',
      },
    });

    expect(result).toEqual({
      user: {
        email: '********',
        accessToken: '********',
        tenantId: '********',
      },
    });
  });

  it('redacts secrets and personal information embedded in log messages', () => {
    const result = maskForLogging(
      'email=person@example.test token=abc123 tenant=tenant-123 https://user:pass@example.test',
    );

    expect(result).not.toContain('person@example.test');
    expect(result).not.toContain('abc123');
    expect(result).not.toContain('tenant-123');
    expect(result).not.toContain('user:pass');
  });

  it('does not emit exception stacks or raw error details', () => {
    const error = new Error('Failure for person@example.test');
    const result = maskForLogging(error);

    expect(result).toEqual({
      name: 'Error',
      message: 'Failure for ********',
    });
    expect(result).not.toHaveProperty('stack');
  });
});
