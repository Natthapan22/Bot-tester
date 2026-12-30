import { loadSite } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';

for (const c of suiteCases(await loadSite(), 'smoke')) {
  test(`${c.id} ${c.title}`, { tag: '@smoke' }, async ({ page, open }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(c.page!);
    await expect(c.page!.ready(page)).toBeVisible();
    expect(await page.locator('body').innerText(), 'หน้าต้องไม่ขาว').not.toBe('');
    expect(errors, 'ต้องไม่มี error จากสคริปต์').toEqual([]);
  });
}
