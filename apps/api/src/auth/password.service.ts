import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// OWASP scrypt profile: N=2^15, r=8, p=3. Node 22 has no built-in Argon2.
// Keep parameters encoded so future formats can be migrated deliberately.
const parameters = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, parameters, (error, key) => (error ? reject(error) : resolve(key)));
  });

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await derive(password, salt);
    return `scrypt$32768$8$3$${salt.toString('hex')}$${key.toString('hex')}`;
  }

  async verify(password: string, encoded: string | null): Promise<boolean> {
    const match = encoded?.match(/^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/);
    // Unknown users still pay the same password derivation cost.
    const salt = match ? Buffer.from(match[1]!, 'hex') : Buffer.alloc(16);
    const actual = await derive(password, salt);
    const expected = match ? Buffer.from(match[2]!, 'hex') : Buffer.alloc(64);
    return timingSafeEqual(actual, expected) && Boolean(match);
  }
}
