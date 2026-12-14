import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { loginRequestSchema } from '@pagegrove/contracts';
import { parseInput } from '../common/application-error';
import { Public } from './auth.metadata';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
import { SessionCookieService } from './session-cookie.service';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionCookieService) private readonly cookies: SessionCookieService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(
      parseInput(loginRequestSchema, body),
      request.ip ?? 'unknown',
      this.cookies.read(request),
    );
    this.cookies.write(response, result.token, result.expiresAt);
    return result.session;
  }

  @Get('session')
  session(@Req() request: AuthenticatedRequest) {
    const { user, csrfToken, expiresAt } = request.auth;
    return { user, csrfToken, expiresAt };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(request.auth.tokenHash);
    this.cookies.clear(response);
  }
}
