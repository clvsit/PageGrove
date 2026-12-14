import 'reflect-metadata';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Module,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import helmet from 'helmet';
import { z } from 'zod';
import { vaultAction } from '@pagegrove/contracts';
import { Vault } from './vault/vault';
import { digest } from './vault/files';

const dist = resolve(__dirname, '../../web/dist');
const token = randomBytes(32).toString('hex');
@Controller()
class PersonalController {
  constructor(@Inject(Vault) private readonly vault: Vault) {}
  @Get()
  home(@Res() res: Response) {
    res
      .type('html')
      .send(
        readFileSync(resolve(dist, 'personal.html'), 'utf8').replace('SESSION_PLACEHOLDER', token),
      );
  }
  @Get('api/tree')
  tree(@Query('refresh') refresh: string) {
    return this.vault.scan(refresh === '1');
  }
  @Get('api/page')
  page(@Query('path') path: string) {
    const content = this.vault.read(path);
    return { content, hash: digest(content) };
  }
  @Post('api/page')
  save(@Body() input: unknown) {
    const result = z
      .object({ path: z.string().max(4096), hash: z.string().length(64), content: z.string() })
      .safeParse(input);
    if (!result.success) throw new BadRequestException('无效的页面内容');
    const { path, hash, content } = result.data;
    return this.vault.save(path, hash, content);
  }
  @Post('api/change')
  change(@Body() input: unknown) {
    const result = z.object({ action: vaultAction, version: z.string() }).safeParse(input);
    if (!result.success) throw new BadRequestException('请检查页面名称和操作参数');
    return this.vault.change(result.data.action, result.data.version);
  }
}
@Module({})
class PersonalModule {}
export async function personal(root: string, port: number) {
  const vault = new Vault(root);
  const app = await NestFactory.create<NestExpressApplication>(
    {
      module: PersonalModule,
      controllers: [PersonalController],
      providers: [{ provide: Vault, useValue: vault }],
    },
    { logger: ['error'] },
  );
  app.useBodyParser('json', { limit: '8mb' });
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    const host = '127.0.0.1:' + port;
    res.setHeader('Cache-Control', 'no-store');
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      (req.method !== 'GET' && req.headers.origin !== 'http://' + host) ||
      (req.path !== '/' &&
        !req.path.startsWith('/assets/') &&
        req.get('x-pagegrove-session') !== token)
    ) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  app.useStaticAssets(resolve(dist, 'assets'), { prefix: '/assets/' });
  app.getHttpServer().once('close', () => vault.close());
  await app.listen(port, '127.0.0.1');
  return app;
}
if (require.main === module) {
  const root = process.argv[2];
  if (!root) throw new Error('请指定知识库目录，例如 pnpm personal "D:/Notes"');
  personal(resolve(root), 4311)
    .then(() => console.log('PageGrove 本地知识库 http://127.0.0.1:4311'))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
