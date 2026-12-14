import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Environment } from '../config/environment';

@Injectable()
export class SessionCookieService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService<Environment, true>) {}

  private get secure() {
    return this.config.get('NODE_ENV', { infer: true }) === 'production';
  }
  private get name() {
    return this.secure ? '__Host-pagegrove_session' : 'pagegrove_session';
  }
  private get options() {
    return { httpOnly: true, secure: this.secure, sameSite: 'lax' as const, path: '/' };
  }

  read(request: Request): string | null {
    // Accept only one well-formed opaque token. No decoding or identity data in cookies.
    const values = (request.headers.cookie ?? '')
      .split(';')
      .map((value) => value.trim())
      .filter((value) => value.startsWith(`${this.name}=`));
    if (values.length !== 1) return null;
    const token = values[0]!.slice(this.name.length + 1);
    return /^[a-f0-9]{64}$/.test(token) ? token : null;
  }

  write(response: Response, token: string, expiresAt: Date) {
    response.cookie(this.name, token, { ...this.options, expires: expiresAt });
  }

  clear(response: Response) {
    response.clearCookie(this.name, this.options);
  }
}
