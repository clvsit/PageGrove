import { copyFile } from 'node:fs/promises';
import { constants } from 'node:fs';

try {
  await copyFile(
    new URL('../.env.example', import.meta.url),
    new URL('../.env', import.meta.url),
    constants.COPYFILE_EXCL,
  );
  console.log('已创建 .env，请按本地数据库配置调整。');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('.env 已存在，保留现有配置。');
}
