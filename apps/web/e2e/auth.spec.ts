import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

test('admin provisions an account, user authorization and session expiry work', async ({
  page,
}, testInfo) => {
  const reviewDir = resolve('../../.impeccable/review');
  await mkdir(reviewDir, { recursive: true });
  const shot = (name: string) =>
    page.screenshot({
      path: resolve(reviewDir, `${name}-${testInfo.project.name}.png`),
      fullPage: true,
    });
  const email = `created-${testInfo.project.name}@example.test`;
  const password = 'Created-user-password-2026';
  await page.goto('/admin/users');
  await expect(page).toHaveURL(/\/login\?/);
  await expect(page.getByRole('link', { name: /注册/ })).toHaveCount(0);
  await shot('login');
  await page.getByLabel('邮箱', { exact: true }).fill('admin@example.test');
  await page.getByLabel('密码', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('邮箱或密码不正确');
  await page.getByLabel('密码', { exact: true }).fill('Browser-test-password-2026');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('heading', { name: '账号管理', exact: true })).toBeVisible();
  await page.getByLabel('工作空间', { exact: true }).selectOption({ label: '共享测试空间' });
  await expect(page.getByRole('heading', { name: '共享测试空间', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '保存名称', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: '账号管理', exact: true }).click();
  await page.getByLabel('姓名', { exact: true }).fill('   ');
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('初始密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '创建账号', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('请检查标出的输入项');
  await expect(page.getByLabel('姓名', { exact: true })).toBeFocused();
  await shot('account-validation');
  await page.getByLabel('姓名', { exact: true }).fill(`测试用户${testInfo.project.name}`);
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('初始密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '创建账号', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('已创建');
  await expect(page.getByRole('cell').filter({ hasText: email })).toBeVisible();
  await shot('accounts');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: `测试用户${testInfo.project.name}的空间`, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '账号管理', exact: true })).toHaveCount(0);
  const longName = 'LongWorkspaceName'.repeat(5).slice(0, 80);
  await page.getByLabel('名称', { exact: true }).fill(longName);
  await page.getByRole('button', { name: '保存名称', exact: true }).click();
  await expect(page.getByRole('heading', { name: longName, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await shot('workspace-long-name');
  await page.getByLabel('名称', { exact: true }).fill('我的测试空间');
  await page.getByRole('button', { name: '保存名称', exact: true }).click();
  await expect(page.getByRole('heading', { name: '我的测试空间', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '我的测试空间', exact: true })).toBeVisible();
  await shot('workspace');
  expect(
    await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } })),
  ).toEqual({ local: {}, session: {} });
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === 'pagegrove_session')
      ?.httpOnly,
  ).toBe(true);
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: '你没有访问此页面的权限' })).toBeVisible();
  await page.getByRole('link', { name: '返回工作空间', exact: true }).click();
  const session = await (await page.request.get('/api/v1/auth/session')).json();
  const logout = await page.request.post('/api/v1/auth/logout', {
    headers: {
      Origin: 'http://127.0.0.1:4173',
      'X-PageGrove-Client': 'web',
      'X-CSRF-Token': session.csrfToken,
    },
    data: {},
  });
  expect(logout.status()).toBe(204);
  await page.getByLabel('名称', { exact: true }).fill('失效后不应保存');
  await page.getByRole('button', { name: '保存名称', exact: true }).click();
  await expect(page).toHaveURL(/reason=expired/);
  await expect(page.getByRole('status')).toHaveText('登录已失效，请重新登录。');
  await shot('session-expired');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('login gives a recoverable network error', async ({ page }) => {
  await page.goto('/login');
  await page.route('**/api/v1/auth/login', (route) => route.abort());
  await page.getByLabel('邮箱', { exact: true }).fill('admin@example.test');
  await page.getByLabel('密码', { exact: true }).fill('Browser-test-password-2026');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('请检查网络后重试');
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeEnabled();
});
