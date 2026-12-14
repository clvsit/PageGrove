import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { SiteRole } from '@pagegrove/contracts';
import { ApplicationError } from '../common/application-error';
import type { Environment } from '../config/environment';
import { PUBLIC_ROUTE, SITE_ROLES } from './auth.metadata';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
import { SessionCookieService } from './session-cookie.service';

const isUnsafe = (method: string) => !['GET', 'HEAD', 'OPTIONS'].includes(method);

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ConfigService) private readonly config: ConfigService<Environment, true>) {}
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!isUnsafe(request.method)) return true;
    if (
      request.get('origin') !== this.config.get('WEB_ORIGIN', { infer: true }) ||
      request.get('x-pagegrove-client') !== 'web'
    ) {
      throw new ApplicationError(403, 'CSRF_REJECTED', '请求来源验证失败，请刷新页面后重试');
    }
    if (!request.is('application/json'))
      throw new ApplicationError(415, 'JSON_REQUIRED', '请使用 JSON 请求');
    return true;
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionCookieService) private readonly cookies: SessionCookieService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const token = this.cookies.read(request);
    const session = token ? await this.auth.findSession(token) : null;
    if (!session) {
      this.cookies.clear(response);
      throw new ApplicationError(401, 'AUTH_REQUIRED', '登录已失效，请重新登录');
    }
    if (isUnsafe(request.method)) {
      const csrf = request.get('x-csrf-token') ?? '';
      if (
        !/^[a-f0-9]{64}$/.test(csrf) ||
        !timingSafeEqual(Buffer.from(csrf, 'hex'), Buffer.from(session.csrfToken, 'hex'))
      ) {
        throw new ApplicationError(403, 'CSRF_REJECTED', '会话验证失败，请刷新页面后重试');
      }
    }
    request.auth = session;
    const roles = this.reflector.getAllAndOverride<SiteRole[]>(SITE_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && !roles.includes(session.user.siteRole))
      throw new ApplicationError(403, 'FORBIDDEN', '此操作需要站点管理员权限');
    return true;
  }
}
