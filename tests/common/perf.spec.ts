import { loadSite } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';

const site = await loadSite();
const ROUNDS = 3;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

// การอัดวิดีโอและ trace ทำให้ตัวเลขเพี้ยน
test.use({ video: 'off', trace: 'off' });
test.describe.configure({ mode: 'default', retries: 0, timeout: 90_000 });

for (const c of suiteCases(site, 'perf')) {
  test(`${c.id} ${c.title}`, { tag: '@perf' }, async ({ open, page, site }, info) => {
    test.skip(!site.owned, 'รันเฉพาะเว็บของตัวเอง');
    const rounds: Record<'ttfb' | 'load' | 'lcp' | 'inp' | 'cls', number>[] = [];
    await page.addInitScript(() => {
      const w = window as any;
      w.__vitals = { lcp: 0, cls: 0, inp: 0 };
      new PerformanceObserver(l => { for (const e of l.getEntries()) w.__vitals.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) w.__vitals.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(l => { for (const e of l.getEntries()) w.__vitals.inp = Math.max(w.__vitals.inp, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    });
    const cdp = await page.context().newCDPSession(page);
    for (let i = 0; i < ROUNDS; i++) {
      await cdp.send('Network.clearBrowserCache');
      await page.goto('about:blank'); // บังคับโหลดใหม่เมื่อ path ต่างกันแค่ #hash
      await open(c.page!);
      await page.waitForLoadState('load');
      await page.waitForTimeout(1000);
      // INP ต้องมีการกดจริง ใช้ Tab เพราะไม่เปลี่ยนสถานะของหน้า
      await page.keyboard.press('Tab');
      await page.waitForTimeout(300);
      rounds.push(await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        return { ttfb: nav.responseStart, load: nav.loadEventEnd, ...(window as any).__vitals };
      }));
    }
    const p = site.perf!;
    const limits = { ttfb: p.ttfbMs, load: p.loadMs, lcp: p.lcpMs, inp: p.inpMs, cls: p.cls };
    const table = (Object.keys(limits) as (keyof typeof limits)[]).map(k => {
      const value = median(rounds.map(r => r[k]));
      return { metric: k.toUpperCase(), value: k === 'cls' ? Number(value.toFixed(3)) : Math.round(value), limit: limits[k] };
    });
    await info.attach('vitals.json', { body: JSON.stringify({ rounds, median: table }, null, 2), contentType: 'application/json' });
    info.annotations.push({ type: 'perf', description: table.map(t => `${t.metric} ${t.value}/${t.limit}`).join(', ') });
    expect(table.find(t => t.metric === 'LCP')!.value, 'ต้องวัด LCP ได้').toBeGreaterThan(0);
    expect(table.filter(t => t.value > t.limit).map(t => `${t.metric} ${t.value} เกินเกณฑ์ ${t.limit}`)).toEqual([]);
  });
}
