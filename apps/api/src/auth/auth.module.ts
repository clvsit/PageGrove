import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { OriginGuard, SessionGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { LoginLimiterService } from './login-limiter.service';
import { PasswordService } from './password.service';
import { SessionCookieService } from './session-cookie.service';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    LoginLimiterService,
    PasswordService,
    SessionCookieService,
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [PasswordService],
})
export class AuthModule {}
