import { loadSite, siteUrl } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { XSS_PAYLOADS, suiteCases } from '../../src/suites.ts';

/** header ที่ตั้งผ่าน <meta http-equiv> ได้ตามมาตรฐาน */
const META_OK = ['content-security-policy'];

for (const c of suiteCases(await loadSite(), 'security')) {
  test(`${c.id} ${c.title}`, { tag: '@security' }, async ({ page, site, loginAs }) => {
    test.skip(!site.owned, 'รันเฉพาะเว็บของตัวเอง');
    const s = site.security!;
    const [kind, key] = c.variant!.split(/:(.*)/s);

    if (kind === 'input' || kind === 'url') {
      const dialogs: string[] = [];
      page.on('dialog', d => { dialogs.push(d.message()); void d.dismiss(); });
      for (const payload of XSS_PAYLOADS) {
        await test.step(`ลอง ${payload}`, async () => {
          if (kind === 'input') {
            const input = s.inputs!.find(i => i.key === key)!;
            await page.goto(input.path);
            const field = input.field(page);
            await field.fill(payload);
            await field.press('Enter');
          } else {
            await page.goto(s.urls!.find(u => u.key === key)!.path.replace('{payload}', encodeURIComponent(payload)));
          }
          await page.waitForTimeout(500); // เวลาให้ onerror/onload ทำงานถ้ามีช่องโหว่
          expect(await page.evaluate(() => (window as any).__xss), 'สคริปต์ที่กรอกต้องไม่ทำงาน').toBeUndefined();
        });
      }
      expect(dialogs).toEqual([]);
    }

    if (kind === 'auth') {
      const p = s.protectedPages!.find(x => x.key === key)!;
      await page.goto(p.path);
      await expect(p.redirected(page)).toBeVisible();
    }

    if (kind === 'header') {
      const res = await page.goto('');
      const meta = META_OK.includes(key) ? await page.locator(`meta[http-equiv="${key}" i]`).count() : 0;
      expect((await res!.allHeaders())[key] ?? (meta ? 'ตั้งผ่าน <meta>' : ''), `header ${key}`).not.toBe('');
    }

    if (kind === 'cookies') {
      const user = Object.keys(site.users ?? {})[0];
      if (site.login && user) await loginAs(user); else await page.goto('');
      const weak = (await page.context().cookies(siteUrl(site))).filter(k => !k.httpOnly || !k.secure)
        .map(k => `${k.name}: ขาด ${[!k.httpOnly && 'HttpOnly', !k.secure && 'Secure'].filter(Boolean).join(', ')}`);
      expect(weak).toEqual([]);
    }
  });
}
