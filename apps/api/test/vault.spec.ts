import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { VaultAction } from '@pagegrove/contracts';
import { Vault } from '../src/vault/vault';
import { digest } from '../src/vault/files';

let temp: string, root: string, vault: Vault;
const path = (file: string) => join(root, file);
const change = (action: VaultAction) => vault.change(action, vault.scan().version);
const create = (name: string, parent = '') => change({ kind: 'create', name, parent }).selected;
beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'pagegrove-'));
  root = join(temp, '测试 知识库');
  vault = new Vault(root);
});
afterEach(() => {
  vault.close();
  rmSync(temp, { recursive: true, force: true });
});

it('saves nested page bodies conditionally without recreating deleted files', () => {
  const parent = create('父页');
  create('子页', parent);
  const initial = vault.read('父页');
  const updated = initial + '\n编辑后的正文';
  const { hash, tree } = vault.save('父页', digest(initial), updated);
  expect(vault.read('父页')).toBe(updated);
  expect(() => vault.save('父页', digest(initial), '其他标签页')).toThrow(/磁盘文件/);
  expect(() => vault.save('../外部.md', hash, '越界')).toThrow();
  vault.change({ kind: 'trash', path: '父页' }, tree.version);
  expect(() => vault.save('父页', hash, '丢失的页面')).toThrow(/删除/);
  expect(existsSync(path('父页'))).toBe(false);
});

it('scans existing notes without rewriting bytes and rebuilds SQLite', () => {
  mkdirSync(path('工作'));
  const note = '\uFEFF---\r\nid: one\r\ntitle: 计划\r\n---\r\n# 标题\r\n';
  writeFileSync(path('工作/工作.md'), note);
  writeFileSync(path('无标题.md'), '原文');
  writeFileSync(path('坏文件.md'), Buffer.from([255]));
  const first = vault.scan();
  expect(first.entries).toHaveLength(3);
  expect(first.entries.find((e) => e.path === '工作')).toMatchObject({
    folder: true,
    title: '计划',
    id: 'one',
  });
  expect(first.entries.find((e) => e.path === '坏文件.md')?.warning).toBeTruthy();
  expect(vault.read('无标题.md')).toBe('原文');
  vault.close();
  const index = path('.pagegrove/index.sqlite');
  rmSync(index);
  vault = new Vault(root);
  expect(vault.scan()).toEqual(first);
  expect(readFileSync(path('工作/工作.md'), 'utf8')).toBe(note);
  const db = new DatabaseSync(index, { readOnly: true });
  try {
    expect(db.prepare('SELECT title FROM files WHERE id=?').get('one')?.title).toBe('计划');
  } finally {
    db.close();
  }
  writeFileSync(path('无标题.md'), note);
  expect(vault.scan().entries.filter((e) => e.warning?.includes('重复'))).toHaveLength(2);
});

it('promotes, moves, sorts, renames and restores a subtree without overwriting', () => {
  const a = create('笔记');
  const original = vault.read(a);
  const b = create('记录', a);
  expect(vault.read('笔记')).toBe(original);
  expect(() => change({ kind: 'move', path: '笔记', parent: b })).toThrow();
  const c = create('学习');
  change({ kind: 'move', path: c, parent: '笔记' });
  const before = vault.scan().entries.filter((e) => e.parent === '笔记');
  change({ kind: 'sort', path: before[1]!.path, direction: 'up' });
  expect(
    vault
      .scan(true)
      .entries.filter((e) => e.parent === '笔记')
      .map((e) => e.path),
  ).toEqual(before.map((e) => e.path).reverse());
  change({ kind: 'rename', path: '笔记', name: '归档' });
  expect(vault.read('归档')).toContain('归档');
  const saved = vault.read('归档/记录.md');
  const record = change({ kind: 'trash', path: '归档' }).tree.trash[0]!;
  expect(vault.scan().entries).toHaveLength(0);
  writeFileSync(path('归档.md'), '不能覆盖');
  expect(() => change({ kind: 'restore', path: record.path })).toThrow();
  expect(vault.read('归档.md')).toBe('不能覆盖');
  rmSync(path('归档.md'));
  change({ kind: 'restore', path: record.path });
  expect(vault.read('归档/记录.md')).toBe(saved);
  expect(readdirSync(path('.pagegrove/trash'))).toEqual([]);
});

it('limits ordering edits and preserves unknown frontmatter and body bytes', () => {
  const body = '---\r\ncustom: [one, two]\r\n---\r\n# 你好\r\n';
  for (const file of ['A', 'B', 'C', 'D', 'E']) writeFileSync(path(file + '.md'), body);
  change({ kind: 'sort', path: 'C.md', direction: 'up' });
  expect(vault.scan(true).entries.map((e) => e.title)).toEqual(['A', 'C', 'B', 'D', 'E']);
  expect(vault.read('D.md')).toEqual(body);
  expect(vault.read('C.md')).toContain('custom: [one, two]\r\n');
  expect(vault.read('C.md').endsWith('# 你好\r\n')).toBe(true);
});

it('rejects traversal, junctions, stale requests, duplicate names and rolls back failed promotion', () => {
  const outside = join(temp, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'secret.md'), 'private');
  symlinkSync(outside, path('链接'), 'junction');
  expect(vault.scan().warnings.length).toBeGreaterThan(0);
  expect(() => vault.read('链接/secret.md')).toThrow();
  expect(() => create('../越界')).toThrow();
  expect(() => create('越界', '链接')).toThrow();
  const a = create('计划');
  expect(() => create('计划')).toThrow();
  expect(() => create('计划', a)).toThrow();
  expect(existsSync(path('计划'))).toBe(false);
  const previous = vault.scan();
  writeFileSync(path(a), '外部修改');
  expect(() => vault.change({ kind: 'trash', path: a }, previous.version)).toThrow();
  expect(vault.read(a)).toBe('外部修改');
});

it('recovers an interrupted journal on restart and stops if the target changed', () => {
  const a = create('原页');
  const note = vault.read(a);
  const interrupt = () => {
    mkdirSync(path('.pagegrove/pending'));
    vault.files.move(a, '新页.md');
    vault.close();
  };
  interrupt();
  vault = new Vault(root);
  expect(vault.read(a)).toBe(note);
  interrupt();
  writeFileSync(path('新页.md'), '外部内容');
  expect(() => new Vault(root)).toThrow(/暂停恢复/);
  expect(readFileSync(path('新页.md'), 'utf8')).toBe('外部内容');
});
