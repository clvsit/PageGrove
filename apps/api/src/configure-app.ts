import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/http-exception.filter';

export function configureApp(app: INestApplication, webOrigin: string) {
  app.setGlobalPrefix('api/v1');
  app.use((request: Request, response: Response, next: NextFunction) => {
    const incoming = request.get('x-request-id');
    response.setHeader(
      'x-request-id',
      incoming && /^[\w-]{1,80}$/.test(incoming) ? incoming : randomUUID(),
    );
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(helmet());
  app.enableCors({ origin: webOrigin, credentials: true, exposedHeaders: ['x-request-id'] });
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
}
