import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { createAccountRequestSchema } from '@pagegrove/contracts';
import { AppModule } from '../app.module';
import { AccountsService } from './accounts.service';

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error('请在交互终端中运行；密码不接受命令行参数或管道输入。');
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding);
      callback();
    },
  });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  const secret = async (label: string) => {
    process.stdout.write(label);
    muted = true;
    try {
      return await prompt.question('');
    } finally {
      muted = false;
      process.stdout.write('\n');
    }
  };
  const input = await (async () => {
    try {
      const email = await prompt.question('管理员邮箱：');
      const displayName = await prompt.question('姓名：');
      const password = await secret('密码（至少 12 个字符，输入不回显）：');
      const confirmation = await secret('再次输入密码：');
      if (password !== confirmation) throw new Error('两次密码不一致');
      const parsed = createAccountRequestSchema.safeParse({
        email,
        displayName,
        password,
        siteRole: 'admin',
      });
      if (!parsed.success) throw new Error('邮箱、姓名或密码不符合要求，请重新运行。');
      return parsed.data;
    } finally {
      prompt.close();
    }
  })();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    await app.get(AccountsService).create(input, true);
    console.log('首个站点管理员及个人空间已创建，可以在网页中登录。');
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  // Do not print database errors, SQL bind parameters, or credentials.
  console.error(
    error instanceof Error &&
      (error.message.startsWith('请') ||
        error.message === '两次密码不一致' ||
        error.message.startsWith('邮箱、') ||
        error.message.startsWith('站点管理员'))
      ? error.message
      : '创建管理员失败，请检查数据库、迁移和账号是否已存在。',
  );
  process.exitCode = 1;
});
