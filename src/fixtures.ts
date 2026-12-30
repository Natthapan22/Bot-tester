import { test as base, type Page } from '@playwright/test';
import { assertAllowed, credentials, loadSite, siteUrl, type PageDef, type Site } from './config.ts';
import { reuseResponses, watchRateLimit } from './polite.ts';
import { throttle } from './throttle.ts';

/** ทำให้ page.goto รับ path ของเว็บ เช็ก allowlist และหน่วงก่อนเปิดทุกครั้ง */
export function guardPage(page: Page, site: Site) {
  const goto = page.goto.bind(page);
  page.goto = async (path, options) => {
    if (path === 'about:blank') return goto(path, options);
    const url = siteUrl(site, path);
    assertAllowed(site, url);
    await throttle(url);
    return goto(url, options);
  };
  return page;
}

export async function login(page: Page, site: Site, user: string) {
  if (!site.login) throw new Error(`sites/${site.name}/site.config.ts ยังไม่มีฟังก์ชัน login`);
  await site.login(page, credentials(site, user));
}

interface Fixtures {
  site: Site;
  loginAs: (user: string) => Promise<void>;
  /** ล็อกอิน (ถ้าหน้านั้นต้องใช้) เปิดหน้า และรอจนพร้อม */
  open: (def: PageDef) => Promise<void>;
}

export const test = base.extend<Fixtures>({
  site: async ({}, use) => use(await loadSite()),
  page: async ({ page, context, site }, use, info) => {
    if (!info.tags.includes('@perf')) await reuseResponses(context, site); // @perf ต้องวัดการโหลดจริง
    const limit = watchRateLimit(page, site);
    await use(guardPage(page, site));
    if (limit.hit) throw limit.hit;
  },
  loginAs: async ({ page, site }, use) => use(user =>
    base.step(`ล็อกอินด้วยผู้ใช้ "${user}"`, () => login(page, site, user))),
  open: async ({ page, loginAs }, use) => use(async def => {
    if (def.user) await loginAs(def.user);
    await base.step(`เปิดหน้า ${def.key} (${def.path || '/'})`, async () => {
      await page.goto(def.path);
      await def.ready(page).waitFor();
    });
  }),
});

export { expect } from '@playwright/test';
