import type { Page } from '@playwright/test';
import { z } from 'zod';
import { defineSite } from '../../../src/config.ts';
import { PORT } from '../../server.ts';

const items = z.object({ items: z.array(z.object({ id: z.number() })) });
const h1 = (p: Page) => p.getByRole('heading', { level: 1 });
const submit = (p: Page) => p.getByRole('button', { name: 'เข้าสู่ระบบ' });

export default defineSite({
  key: 'FX',
  baseURL: `http://127.0.0.1:${PORT}/`,
  allowlist: ['127.0.0.1'],
  owned: true,
  reuseResponses: /\/data\.json$/,
  users: { tester: { username: 'tester', passwordEnv: 'FIXTURE_PASSWORD' } },
  async login(page, c) {
    await page.goto('login');
    await page.getByLabel('ชื่อผู้ใช้').fill(c.username);
    await page.getByLabel('รหัสผ่าน').fill(c.password);
    await submit(page).click();
    await page.getByText('ยินดีต้อนรับ').waitFor();
  },
  pages: [
    { key: 'home', path: '', ready: h1, smoke: true, a11y: true, visual: true, perf: true },
    { key: 'private', path: 'private', user: 'tester', ready: p => p.getByText('ยินดีต้อนรับ'), smoke: true },
    { key: 'no-label', path: 'no-label', ready: h1, a11y: true },
    { key: 'slow', path: 'slow', ready: h1, perf: true },
    ...(process.env.FIXTURE_LIMITED ? [{ key: 'limited', path: 'limited', ready: (p: Page) => p.getByText('slow down'), smoke: true }] : []),
  ],
  api: [
    { key: 'items', title: 'รายการ', path: 'api/items', status: 200, schema: items, tokenEnv: 'FIXTURE_TOKEN', invalid: [{ key: 'page', title: 'หน้าติดลบ', path: 'api/items?page=-1', status: 422 }] },
    { key: 'leaky', title: 'API รั่ว', path: 'api/leaky', status: 200, schema: items, tokenEnv: 'FIXTURE_TOKEN' },
  ],
  perf: { ttfbMs: 600, loadMs: 3000, lcpMs: 2500, inpMs: 300, cls: 0.1 },
  security: {
    inputs: [
      { key: 'search', path: 'search', field: p => p.getByRole('searchbox') },
      { key: 'safe-search', path: 'safe-search', field: p => p.getByRole('searchbox') },
    ],
    protectedPages: [{ key: 'private', path: 'private', redirected: submit }, { key: 'admin', path: 'admin', redirected: submit }],
    headers: ['x-content-type-options', 'content-security-policy'],
  },
  links: { maxPages: 8, external: false },
  explore: { maxDepth: 2, maxPages: 25, maxActions: 20 },
});
