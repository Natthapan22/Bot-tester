import type { Page } from '@playwright/test';
import { isAllowed, loadSite, siteUrl } from '../../src/config.ts';
import { isForbidden } from '../../src/forbidden.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';
import { throttle } from '../../src/throttle.ts';

const collect = (page: Page) => page.evaluate(() => ({
  links: [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].map(a => ({ href: a.href, text: `${a.innerText} ${a.getAttribute('aria-label') ?? ''} ${a.title} ${a.id}`.slice(0, 200) })),
  images: [...document.images].filter(i => i.complete && !i.naturalWidth && (i.currentSrc || i.src) && i.loading !== 'lazy').map(i => i.currentSrc || i.src),
}));

for (const c of suiteCases(await loadSite(), 'links')) {
  test(`${c.id} ${c.title}`, { tag: '@links' }, async ({ page, site, request, open }, info) => {
    const { maxPages, external, maxExternal = 50, ignore = [] } = site.links!;
    test.setTimeout(60_000 + maxPages * 15_000 + (external ? maxExternal * 5_000 : 0));
    const skip = ignore.map(r => new RegExp(r));
    const found = new Map<string, string>(); // url -> หน้าที่พบ
    const broken: string[] = [];
    const unsure: string[] = [];
    const visited = new Set<string>();
    const untouched = new Set<string>();

    const visit = async (where: string) => {
      await page.waitForLoadState('load');
      await page.waitForTimeout(300); // SPA วาดหน้าใหม่หลัง hash เปลี่ยน
      const { links, images } = await collect(page);
      for (const src of images) if (!skip.some(r => r.test(src))) broken.push(`รูปเสีย ${src} (หน้า ${where})`);
      for (const { href, text } of links) {
        const l = href.replace(/#$/, '');
        // ลิงก์ลบ/จ่ายเงินที่ทำงานด้วย GET แค่เปิดก็มีผลแล้ว
        if (/^https?:/.test(l) && isAllowed(site, l) && isForbidden(`${text} ${l.split('#')[0]}`)) { untouched.add(l); continue; }
        if (/^https?:/.test(l) && !skip.some(r => r.test(l)) && !found.has(l)) found.set(l, where);
      }
    };

    for (const def of site.pages) {
      if (visited.size >= maxPages) break;
      await open(def);
      visited.add(page.url());
      await visit(def.path || '/');
    }
    // ไล่ต่อเฉพาะในขอบเขต baseURL
    for (const [url] of found) {
      if (visited.size >= maxPages) break;
      if (visited.has(url) || !isAllowed(site, url) || !url.startsWith(siteUrl(site))) continue;
      visited.add(url);
      await page.goto(url);
      await visit(url);
    }

    // #hash เป็นหน้าเดียวกันสำหรับเซิร์ฟเวอร์ ยิงครั้งเดียว
    const targets = new Map([...found].map(([u, from]) => [u.replace(/#.*/, ''), from]));
    let outside = 0, checked = 0;
    for (const [url, from] of targets) {
      const inside = isAllowed(site, url);
      if (!inside && (!external || ++outside > maxExternal)) continue;
      checked++;
      await throttle(url);
      try {
        const res = await request.get(url, { timeout: 15_000, maxRedirects: 5 });
        // เว็บนอกมักกันบอทด้วย 401/403/429/5xx จึงไม่นับว่าเสีย
        if (inside ? res.status() >= 400 : [404, 410].includes(res.status())) broken.push(`${res.status()} ${url} (หน้า ${from})`);
        else if (res.status() >= 400) unsure.push(`${res.status()} ${url}`);
        await res.dispose();
      } catch (e) {
        const reason = String(e).split('\n')[0];
        (inside || /ENOTFOUND/.test(reason) ? broken : unsure).push(`${reason} ${url} (หน้า ${from})`);
      }
    }
    const summary = `เปิด ${visited.size} หน้า เช็ก ${checked}/${targets.size} URL ไม่แน่ใจ ${unsure.length} ไม่แตะลิงก์ต้องห้าม ${untouched.size}`;
    info.annotations.push({ type: 'links', description: summary });
    await info.attach('links.json', { body: JSON.stringify({ summary, broken, unsure, untouched: [...untouched], visited: [...visited] }, null, 2), contentType: 'application/json' });
    expect(broken.join('\n'), 'ลิงก์และรูปที่เสีย').toBe('');
  });
}
