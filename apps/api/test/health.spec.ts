import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@pagegrove/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/configure-app';
import { DatabaseService } from '../src/database/database.service';
import { HealthController } from '../src/health/health.controller';

describe('HTTP infrastructure', () => {
  let app: INestApplication;
  const ping = vi.fn<() => Promise<void>>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DatabaseService, useValue: { ping } }],
    }).compile();
    app = module.createNestApplication();
    configureApp(app, 'http://localhost:5173');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the shared health contract with security and request ID headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'test-request-01')
      .expect(200);
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
    expect(response.headers['x-request-id']).toBe('test-request-01');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('generates a safe request ID and applies the configured CORS origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'bad value')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    expect(response.headers['x-request-id']).toMatch(/^[\da-f-]{36}$/);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('distinguishes a running process from database readiness', async () => {
    ping.mockResolvedValueOnce(undefined);
    const ready = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(ready.body.database).toBe('up');
    ping.mockRejectedValueOnce(new Error('postgresql://user:secret@private-host/db'));
    const failed = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(failed.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(failed.body)).not.toContain('secret');
    expect(failed.body.requestId).toBeTruthy();
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });

  it('uses the same error envelope for missing routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/missing').expect(404);
    expect(response.body.error.code).toBe('HTTP_404');
    expect(response.body.requestId).toBeTruthy();
  });
});
