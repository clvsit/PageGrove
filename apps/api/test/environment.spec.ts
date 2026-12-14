import { describe, expect, it } from 'vitest';
import { validateEnvironment } from '../src/config/environment';

describe('environment validation', () => {
  it('coerces the port and applies development defaults', () => {
    const result = validateEnvironment({
      DATABASE_URL: 'postgresql://user:secret@localhost/db',
      API_PORT: '3100',
    });
    expect(result.API_PORT).toBe(3100);
    expect(result.NODE_ENV).toBe('development');
  });

  it.each([
    { DATABASE_URL: 'https://example.com/db' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', API_PORT: '0' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', API_PORT: '65536' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', NODE_ENV: 'typo' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', SESSION_TTL_HOURS: '0' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', SESSION_TTL_HOURS: '721' },
    { DATABASE_URL: 'postgresql://user:secret@localhost/db', NODE_ENV: 'production' },
    {
      DATABASE_URL: 'postgresql://user:secret@localhost/db',
      WEB_ORIGIN: 'https://example.com/path',
    },
    {},
  ])('rejects invalid startup configuration without exposing secrets', (input) => {
    expect(() => validateEnvironment(input)).toThrow('Invalid environment variables:');
    try {
      validateEnvironment(input);
    } catch (error) {
      expect(String(error)).not.toContain('secret');
    }
  });
});
