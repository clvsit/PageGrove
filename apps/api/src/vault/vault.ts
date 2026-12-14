import { DatabaseSync } from 'node:sqlite';
import { basename, posix } from 'node:path';
import { readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { BadRequestException, HttpException } from '@nestjs/common';
import type { VaultAction, VaultEntry, VaultTree } from '@pagegrove/contracts';
import { checkName, conflict, digest, Files } from './files';
import { initial, metadata, update } from './markdown';

const child = (parent: string, name: string) => (parent ? parent + '/' + name : name);
const stem = (name: string) => name.replace(/\.md$/i, '');
const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const trash = '.pagegrove/trash';
const compare = (a: VaultEntry, b: VaultEntry) =>
  a.order - b.order ||
  a.path.localeCompare(b.path, 'zh-CN') ||
  (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

export class Vault {
  readonly files: Files;
  private db?: DatabaseSync;
  private previous?: VaultTree;
  private signatures = new Map<string, string>();
  constructor(root: string) {
    this.files = new Files(root);
    try {
      const name = '.pagegrove/index.sqlite';
      for (const suffix of ['-journal', '-wal', '-shm']) this.files.at(name + suffix);
      this.db = new DatabaseSync(this.files.at(name));
      this.db.exec(
        'PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY,id TEXT,title TEXT,ordering REAL,signature TEXT)',
      );
    } catch {
      this.close();
    }
  }
  close() {
    this.db?.close();
    this.db = undefined;
  }
  scan(force = false): VaultTree {
    const entries: VaultEntry[] = [];
    const warnings: string[] = [];
    const signatures = new Map<string, string>();
    const ids = new Map<string, VaultEntry[]>();
    const old = new Map(this.previous?.entries.map((entry) => [entry.file, entry]));
    const walk = (parent: string, folder?: VaultEntry) => {
      const names = readdirSync(parent ? this.files.at(parent) : this.files.root).sort();
      for (const name of names) {
        if (['.git', '.svn', '.hg', '.pagegrove'].includes(name.toLowerCase())) continue;
        if (!parent && name.toLowerCase() === 'assets') continue;
        const path = child(parent, name);
        try {
          const stat = this.files.stat(path);
          if (!stat) continue;
          if (stat.isDirectory()) {
            const entry = { path, parent, title: name, folder: true, order: 0 };
            entries.push(entry);
            walk(path, entry);
          } else if (/\.md$/i.test(name)) {
            const same = folder && !folder.file && stem(name) === posix.basename(parent);
            const entry: VaultEntry = same
              ? folder
              : { path, parent, title: stem(name), folder: false, order: 0 };
            if (!same) entries.push(entry);
            entry.file = path;
            const sig = [stat.ino, stat.ctimeMs, stat.mtimeMs, stat.size].join(':');
            signatures.set(path, sig);
            const cached = old.get(path);
            try {
              const data =
                !force && cached && !cached.warning && this.signatures.get(path) === sig
                  ? cached
                  : metadata(this.files.read(path));
              entry.id = data.id;
              entry.title = data.title ?? entry.title;
              entry.order = data.order;
              if (entry.id) ids.set(entry.id, [...(ids.get(entry.id) ?? []), entry]);
            } catch {
              entry.warning = '无法读取 UTF-8 正文或解析元数据';
            }
          }
        } catch {
          warnings.push('已跳过不可访问的文件或链接 · ' + path);
        }
      }
    };
    walk('');
    for (const group of ids.values())
      if (group.length > 1) for (const item of group) item.warning = '页面 ID 重复，请先修复源文件';
    entries.sort(compare);
    const deleted: VaultTree['trash'] = [];
    for (const key of readdirSync(this.files.at(trash))) {
      const path = child(trash, key);
      try {
        const original = this.files.read(path + '/original');
        this.files.at(original);
        if (this.files.stat(path + '/item')) deleted.push({ path, original });
      } catch {
        warnings.push('回收站记录异常 · ' + key);
      }
    }
    const version = digest(JSON.stringify([entries, deleted, [...signatures]]));
    if (this.db && (force || version !== this.previous?.version)) {
      try {
        this.db.exec('BEGIN; DELETE FROM files');
        const insert = this.db.prepare('INSERT INTO files VALUES(?,?,?,?,?)');
        for (const e of entries)
          if (e.file) insert.run(e.file, e.id ?? null, e.title, e.order, signatures.get(e.file)!);
        this.db.exec('COMMIT');
      } catch {
        this.close();
      }
    }
    if (!this.db) warnings.push('SQLite 索引不可用，当前直接读取文件');
    this.signatures = signatures;
    return (this.previous = {
      name: basename(this.files.root),
      entries,
      trash: deleted,
      warnings,
      version,
    });
  }

  read(path: string) {
    const entry = this.scan().entries.find((e) => e.path === path);
    if (!entry?.file) conflict('找不到页面，请重新扫描');
    return this.files.read(entry.file);
  }

  save(path: string, hash: string, content: string) {
    const entry = this.scan().entries.find((e) => e.path === path);
    if (!entry?.file) conflict('页面已移动或删除，请先下载当前内容');
    const file = entry.file;
    const original = this.files.read(file);
    if (digest(original) !== hash) conflict('磁盘文件已修改。请先下载当前内容，再重新加载磁盘版本');
    if (content !== original) {
      if (Buffer.from(content).toString('utf8') !== content) conflict('正文含无效字符，无法保存');
      this.files.transaction(() => {
        this.files.write(file, content, original);
        return path;
      });
    }
    return { hash: digest(content), tree: this.scan() };
  }

  change(action: VaultAction, version: string) {
    const tree = this.scan();
    if (tree.version !== version) conflict('知识库已有变化，请刷新后重试');
    const find = (path: string) =>
      tree.entries.find((e) => e.path === path) ?? conflict('页面不存在');
    const f = this.files;
    const validate = (parent: string, name: string) => {
      checkName(name);
      if (
        ['.git', '.svn', '.hg', '.pagegrove'].includes(name.toLowerCase()) ||
        (!parent && name.toLowerCase() === 'assets')
      )
        conflict('知识库保留名称');
      if (parent && name === posix.basename(parent)) conflict('该名称保留给父页面');
    };
    const available = (parent: string, name: string, except?: VaultEntry) => {
      validate(parent, name);
      if (
        tree.entries.some(
          (e) =>
            e !== except &&
            e.parent === parent &&
            (e.title === name ||
              (e.folder ? posix.basename(e.path) : stem(posix.basename(e.path))) === name),
        )
      )
        conflict('同级页面已存在');
    };
    const promote = (entry: VaultEntry) => {
      if (entry.folder) return entry.path;
      if (entry.warning) conflict(entry.warning);
      const dir = stem(entry.path);
      validate(entry.parent, posix.basename(dir));
      f.directory(dir);
      f.move(entry.path, child(dir, posix.basename(entry.path)));
      return dir;
    };
    const edit = (entry: VaultEntry, patch: { title?: string; order?: number }) => {
      if (entry.warning) conflict(entry.warning);
      if (entry.file) {
        const original = f.read(entry.file);
        f.write(entry.file, update(original, patch), original);
      } else if (patch.order !== undefined)
        f.write(
          child(entry.path, posix.basename(entry.path) + '.md'),
          initial(entry.title, patch.order),
        );
    };
    const run = () => {
      if (action.kind === 'restore') {
        const record =
          tree.trash.find((e) => e.path === action.path) ?? conflict('回收站记录不存在');
        const parent = parentOf(record.original);
        if (parent && !find(parent).folder) conflict('请先恢复父目录');
        const folder = f.stat(record.path + '/item')?.isDirectory();
        const name = posix.basename(record.original);
        if (!folder && !/\.md$/i.test(name)) conflict('无效的回收站记录');
        available(parent, folder ? name : stem(name));
        f.move(record.path + '/item', record.original);
        f.discard(record.path + '/original');
        f.discard(record.path);
        return record.original;
      }
      if (action.kind === 'create' || action.kind === 'move') {
        const entry = action.kind === 'move' ? find(action.path) : undefined;
        if (entry?.warning) conflict(entry.warning);
        if (entry && (action.parent === entry.path || action.parent.startsWith(entry.path + '/')))
          conflict('不能移动到自身或下级页面');
        const parent = action.parent ? promote(find(action.parent)) : '';
        const name = action.kind === 'create' ? action.name : posix.basename(action.path);
        available(parent, entry && !entry.folder ? stem(name) : name);
        const target = child(parent, entry ? name : name + '.md');
        if (entry) f.move(entry.path, target);
        else f.write(target, initial(name, 0));
        return target;
      }
      const entry = find(action.path);
      if (action.kind === 'trash') {
        const dir = trash + '/' + randomUUID();
        f.directory(dir);
        f.write(dir + '/original', entry.path);
        f.move(entry.path, dir + '/item');
        return '';
      }
      if (action.kind === 'rename') {
        available(entry.parent, action.name, entry);
        if (
          entry.folder &&
          tree.entries.some(
            (e) => e.parent === entry.path && e.file === child(entry.path, action.name + '.md'),
          )
        )
          conflict('该名称与子页面冲突');
        const target = child(entry.parent, action.name + (entry.folder ? '' : '.md'));
        edit(entry, { title: action.name });
        if (entry.folder && entry.file) {
          const dest = child(entry.path, action.name + '.md');
          if (dest !== entry.file) f.move(entry.file, dest);
        }
        if (target !== entry.path) f.move(entry.path, target);
        return target;
      }
      const siblings = tree.entries.filter((e) => e.parent === entry.parent);
      const index = siblings.indexOf(entry);
      const next = index + (action.direction === 'up' ? -1 : 1);
      if (!siblings[next]) conflict('已经在边界位置');
      siblings.splice(index, 1);
      siblings.splice(next, 0, entry);
      // Prefer a single write. Imported pages often share order 0, so split
      // only the shorter side of that tie when there is no gap.
      const left = siblings[next - 1]?.order;
      const right = siblings[next + 1]?.order;
      const rank =
        left === undefined ? right! - 1 : right === undefined ? left + 1 : left / 2 + right / 2;
      if (Number.isFinite(rank) && rank > (left ?? -Infinity) && rank < (right ?? Infinity)) {
        edit(entry, { order: rank });
      } else {
        let start = next,
          end = next;
        while (start > 0 && siblings[start - 1]!.order === left) start--;
        while (end + 1 < siblings.length && siblings[end + 1]!.order === right) end++;
        const prefix = next - start <= end - next;
        const first = prefix ? start : next;
        const last = prefix ? next : end;
        const low = siblings[first - 1]?.order ?? (right ?? 0) - (last - first + 2);
        const high = siblings[last + 1]?.order ?? (left ?? 0) + (last - first + 2);
        let previous = low;
        for (let i = first; i <= last; i++) {
          const order = low + ((high - low) * (i - first + 1)) / (last - first + 2);
          if (!(order > previous && order < high))
            conflict('排序值超出可用范围，请检查 order 字段');
          edit(siblings[i]!, { order });
          previous = order;
        }
      }
      return entry.path;
    };
    try {
      const selected = f.transaction(run);
      return { selected, tree: this.scan(true) };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadRequestException('操作未完成，请检查文件权限、名称和磁盘空间');
    }
  }
}
