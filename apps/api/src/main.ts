import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import type { Environment } from './config/environment';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  // Bound document payload size; raise deliberately when attachment APIs arrive.
  app.useBodyParser('json', { limit: '1mb' });
  configureApp(app, config.get('WEB_ORIGIN', { infer: true }));
  const port = config.get('API_PORT', { infer: true });
  await app.listen(port, '127.0.0.1');
  Logger.log(`API listening at http://localhost:${port}/api/v1`, 'Bootstrap');
}

bootstrap().catch(() => {
  Logger.error(
    'API startup failed. Check environment configuration and port availability.',
    undefined,
    'Bootstrap',
  );
  process.exitCode = 1;
});
