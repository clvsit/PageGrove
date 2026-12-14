import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('个人知识库独立启动、同步目录、创建子页及恢复', async ({ page, request }) => {
  const root = mkdtempSync(join(tmpdir(), 'pagegrove-web-'));
  const { personal } = createRequire(import.meta.url)('../../api/dist/personal.js');
  const server = await personal(root, 4312);
  try {
    const origin = 'http://127.0.0.1:4312';
    expect((await request.get(origin + '/api/tree')).status()).toBe(403);
    await page.goto(origin);
    await expect(page.getByText(/知识库还是空的/)).toBeVisible();
    writeFileSync(join(root, '测试页面.md'), '# 外部笔记');
    await expect(page.locator('.tiptap h1')).toHaveText('外部笔记', { timeout: 12000 });
    await page.getByRole('button', { name: '＋ 子页面' }).click();
    await page.getByLabel('页面名称').fill('第二页');
    await page.getByRole('button', { name: '确认' }).click();
    await expect(page.getByRole('heading', { name: '第二页' })).toBeVisible();
    const editor = page.locator('.tiptap');
    await editor.click();
    await page.keyboard.type('/');
    await page.getByRole('group', { name: '插入块' }).getByText('标题', { exact: true }).click();
    await page.keyboard.insertText('新笔记');
    await page.keyboard.press('Enter');
    await editor.evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', '粘贴内容');
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      );
    });
    await expect(editor.locator('h2')).toHaveText('新笔记');
    await expect(editor).toContainText('粘贴内容');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('已保存');
    await page.getByRole('button', { name: '测试页面', exact: true }).click();
    await expect(editor).toHaveText('外部笔记');
    await page.getByRole('button', { name: '第二页', exact: true }).click();
    await expect(editor).toContainText('粘贴内容');
    await page.getByRole('button', { name: '重命名' }).click();
    await page.getByLabel('页面名称').fill('新标题');
    await page.getByRole('button', { name: '确认' }).click();
    await expect(page.getByRole('heading', { name: '新标题' })).toBeVisible();
    await page.getByRole('button', { name: '测试页面', exact: true }).click();
    await page.getByRole('button', { name: '移入回收站' }).click();
    await page.getByRole('button', { name: '确认' }).click();
    await page.getByRole('button', { name: '回收站 · 1' }).click();
    await page.getByRole('button', { name: '恢复' }).click();
    await expect(page.getByRole('button', { name: '新标题' })).toBeVisible();
    expect(readFileSync(join(root, '测试页面', '测试页面.md'), 'utf8')).toBe('# 外部笔记');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  } finally {
    await page.close();
    await server.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('Markdown 编辑、引用块与磁盘冲突', async ({ page }) => {
  const root = mkdtempSync(join(tmpdir(), 'pagegrove-editor-'));
  const { personal } = createRequire(import.meta.url)('../../api/dist/personal.js');
  const file = join(root, '笔记.md');
  const prefix = '\uFEFF---\r\ncustom: [一, 二]\r\ntitle: 试验\r\n---\r\n';
  const body = [
    '# 标题',
    '中文 **加粗** 和 *斜体*',
    '> 引用',
    '- 上级\n  - 子级',
    '- [x] 已完成\n- [ ] 待办',
    '```js\nconst n = 1;\n```',
    '---',
    '| 甲 | 乙 |\n| --- | --- |\n| 一 | 二 |',
    '最后一行',
  ].join('\n\n');
  const sample = prefix + body.replace(/\n/g, '\r\n');
  writeFileSync(file, sample);
  const server = await personal(root, 4312);
  try {
    await page.goto('http://127.0.0.1:4312');
    const rich = page.locator('.tiptap');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(rich.locator('table')).toBeVisible();
    await expect(rich.locator('li li')).toHaveText('子级');
    await expect(rich.locator('input[type=checkbox]').first()).toBeChecked();
    await button('源码').click();
    await button('块编辑').click();
    expect(readFileSync(file, 'utf8')).toBe(sample);
    await rich.locator('p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.insertText('中文输入');
    await button('撤销').click();
    await expect(rich).not.toContainText('中文输入');
    await button('重做').click();
    await expect(rich).toContainText('中文输入');
    await button('标记引用块').click();
    await button('复制块').click();
    await button('保存').click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('已保存');
    const disk = readFileSync(file, 'utf8');
    expect(disk.startsWith(prefix)).toBe(true);
    const ids = [...disk.matchAll(/pg:block ([\w-]+)/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(2);
    await page.reload();
    await expect(rich.locator('[data-block-id]')).toHaveCount(2);
    await rich.locator('[data-block-id]').last().click();
    await button('⠿ 拖动当前块').dragTo(rich.locator('h1'), { targetPosition: { x: 10, y: 2 } });
    await expect(rich.locator('[data-block-id]').first()).toHaveAttribute('data-block-id', ids[1]!);
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('status')).toHaveText('已保存');
    await page.reload();
    await expect(rich.locator('[data-block-id]').first()).toHaveAttribute('data-block-id', ids[1]!);
    await button('源码').click();
    const input = page.getByLabel('Markdown 源码');
    await input.fill('<!-- 未知扩展 -->\n原始内容');
    await button('块编辑').click();
    await expect(input).toBeVisible();
    await button('保存').click();
    await expect(page.getByRole('status')).toHaveText('已保存');
    await page.reload();
    await expect(input).toHaveValue('<!-- 未知扩展 -->\n原始内容');
    await input.fill('保留我的修改');
    writeFileSync(file, '其他编辑器');
    await button('保存').click();
    await expect(page.getByRole('alert')).toContainText('磁盘文件已修改');
    await expect(input).toHaveValue('保留我的修改');
    expect(readFileSync(file, 'utf8')).toBe('其他编辑器');
  } finally {
    await page.close();
    await server.close();
    rmSync(root, { recursive: true, force: true });
  }
});
