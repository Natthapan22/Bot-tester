import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadSite } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';

for (const c of suiteCases(await loadSite(), 'visual')) {
  test(`${c.id} ${c.title}`, { tag: '@visual' }, async ({ page, open }, info) => {
    await open(c.page!);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const name = `${c.page!.key}.png`;
    const mask = c.page!.mask?.(page) ?? [];
    const baseline = info.snapshotPath(name, { kind: 'screenshot' });
    // รอบแรกยังไม่มีอะไรให้เทียบ เก็บเป็น baseline แล้วข้าม ไม่นับว่าผ่าน
    const first = !existsSync(baseline);
    if (first) {
      mkdirSync(dirname(baseline), { recursive: true });
      await page.waitForTimeout(1000); // รอ animation ตอนเปิดหน้า
      await page.screenshot({ path: baseline, animations: 'disabled', caret: 'hide', scale: 'css', mask });
    }
    test.skip(first, 'รอบแรก: เก็บ baseline แล้ว รอบหน้าจึงเทียบได้');
    await expect(page).toHaveScreenshot(name, { mask });
  });
}
