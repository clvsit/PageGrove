import { ConflictException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { z } from 'zod';

export function conflict(reason: string): never {
  throw new ConflictException(reason);
}
export const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
export function checkName(name: string) {
  if (
    !name ||
    /[<>:"/\\|?*\p{Cc}]/u.test(name) ||
    /[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)
  )
    conflict('名称含有不支持的字符或保留名称');
}
const internal = '.pagegrove';
const pending = internal + '/pending';
const stepSchema = z.object({ from: z.string(), to: z.string(), identity: z.string() });
type Step = z.infer<typeof stepSchema>;

export class Files {
  readonly root: string;
  constructor(root: string) {
    mkdirSync(root, { recursive: true });
    this.root = realpathSync.native(root);
    if (!this.stat(internal)) {
      mkdirSync(this.at(internal));
      this.put(internal + '/vault-v1', 'PageGrove\n');
    } else if (
      !this.stat(internal + '/vault-v1')?.isFile() ||
      this.read(internal + '/vault-v1') !== 'PageGrove\n'
    ) {
      conflict('已有 .pagegrove 目录未识别，请检查目录后再打开');
    }
    if (this.stat(pending)) this.rollback();
    if (!this.stat(internal + '/trash')) mkdirSync(this.at(internal + '/trash'));
  }

  // Check every component, including internal paths read from recovery records.
  at(path: string) {
    let current = this.root;
    for (const part of path.split('/')) {
      checkName(part);
      current = join(current, part);
      const stat = lstatSync(current, { throwIfNoEntry: false });
      if (!stat) continue;
      if (
        stat.isSymbolicLink() ||
        (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1)) ||
        relative(current, realpathSync.native(current)) !== ''
      )
        conflict('不支持链接或特殊文件');
    }
    return current;
  }
  stat(path: string) {
    return lstatSync(this.at(path), { throwIfNoEntry: false });
  }
  read(path: string) {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      readFileSync(this.at(path)),
    );
  }
  private put(path: string, body: string) {
    writeFileSync(this.at(path), body, { flag: 'wx', flush: true });
  }
  private identity(path: string) {
    const stat = this.stat(path);
    if (!stat) return null;
    return stat.isDirectory()
      ? 'd' + stat.ino
      : 'f' + stat.ino + ':' + digest(readFileSync(this.at(path)));
  }

  // Stage new bytes and directories. Every visible change is a reversible rename.
  write(path: string, body: string, original?: string) {
    const temp = pending + '/' + randomUUID();
    this.put(temp, body);
    if (original !== undefined) {
      const backup = pending + '/' + randomUUID();
      this.move(path, backup);
      if (this.read(backup) !== original) conflict('文件已被其他程序修改，请重新扫描');
    }
    this.move(temp, path);
  }
  directory(path: string) {
    const temp = pending + '/' + randomUUID();
    mkdirSync(this.at(temp));
    this.move(temp, path);
  }
  discard(path: string) {
    this.move(path, pending + '/' + randomUUID());
  }
  move(from: string, to: string) {
    if (this.stat(to)) conflict('目标位置已被占用，请换一个名称或位置');
    const identity = this.identity(from);
    if (!identity) conflict('源文件已变化，请重新扫描');
    const record = pending + '/' + String(this.steps++).padStart(8, '0') + '.json';
    this.put(record + '.tmp', JSON.stringify({ from, to, identity }));
    renameSync(this.at(record + '.tmp'), this.at(record));
    if (this.stat(to) || this.identity(from) !== identity) conflict('文件已变化，请重新扫描');
    renameSync(this.at(from), this.at(to));
  }
  private steps = 0;
  transaction(run: () => string) {
    if (this.stat(pending)) conflict('有未恢复的操作，请检查后重启');
    mkdirSync(this.at(pending));
    this.steps = 0;
    let result: string;
    try {
      result = run();
    } catch (error) {
      this.rollback();
      throw error;
    }
    this.finish();
    return result;
  }
  private rollback() {
    const records = readdirSync(this.at(pending))
      .filter((name) => /^\d+\.json$/.test(name))
      .sort()
      .reverse();
    for (const name of records) {
      const record = pending + '/' + name;
      const { from, to, identity }: Step = stepSchema.parse(JSON.parse(this.read(record)));
      const before = this.identity(from);
      const after = this.identity(to);
      if (before === null && after === identity) renameSync(this.at(to), this.at(from));
      else if (before !== identity)
        conflict('操作中断后文件发生变化，已暂停恢复。请检查 .pagegrove/pending');
      unlinkSync(this.at(record));
    }
    this.finish();
  }
  private finish() {
    // Renaming the journal commits the operation. Never recursively remove user content.
    const done = internal + '/done-' + randomUUID();
    renameSync(this.at(pending), this.at(done));
    for (const name of readdirSync(this.at(done))) {
      const path = done + '/' + name;
      if (this.stat(path)?.isDirectory()) rmdirSync(this.at(path));
      else unlinkSync(this.at(path));
    }
    rmdirSync(this.at(done));
  }
}
