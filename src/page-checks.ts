import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

export const MOBILE_WIDTH = 390;
export interface Finding { kind: 'ล้นจอมือถือ' | 'รูปเสีย' | 'การเข้าถึง' | 'โหลดช้า' | 'หน้ากระตุก'; message: string; detail?: string }

const SLOW_MS = 5000;
/** เกณฑ์ "แย่" ของ Core Web Vitals */
const POOR_CLS = 0.25;

/** หน้าไม่มีอะไรให้เห็นเลย ให้เวลา SPA วาดหน้าก่อนตัดสิน */
export const isBlank = (page: Page) => page.waitForFunction(
  () => !!document.body?.innerText.trim() || !!document.querySelector('img, svg, canvas, video, iframe'), undefined, { timeout: 8000 }).then(() => false, () => true);

export async function checkMobile(page: Page): Promise<Finding[]> {
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: MOBILE_WIDTH, height: 844 });
  await page.waitForTimeout(400);
  const over = await page.evaluate(() => {
    const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (extra <= 1) return null;
    const worst = [...document.body.querySelectorAll('*')].map(e => ({ e, right: e.getBoundingClientRect().right })).sort((a, b) => b.right - a.right)[0]?.e;
    return { extra, el: worst ? `<${worst.tagName.toLowerCase()}${typeof worst.className === 'string' && worst.className ? ` class="${worst.className.slice(0, 80)}"` : ''}>` : '' };
  });
  await page.setViewportSize(desktop);
  return over ? [{ kind: 'ล้นจอมือถือ', message: `กว้างเกินจอ ${MOBILE_WIDTH}px จาก ${over.el}`, detail: `เกินอยู่ ${over.extra}px` }] : [];
}

/** เลื่อนลงจนสุดให้รูปและส่วนที่โหลดทีหลังทำงาน แล้วกลับขึ้นบน */
export const scrollThrough = (page: Page) => page.evaluate(async () => {
  for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 15; y += innerHeight, i++) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
  scrollTo(0, 0);
});

/** วัดก่อนเลื่อนหน้า เฉพาะตอนที่เบราว์เซอร์โหลดหน้าใหม่จริง (ไม่ใช่แค่เปลี่ยน #hash) */
export async function checkSpeed(page: Page): Promise<Finding[]> {
  const m = await page.evaluate(async () => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    let cls = 0;
    const o = new PerformanceObserver(l => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) cls += e.value; });
    o.observe({ type: 'layout-shift', buffered: true });
    await new Promise(r => setTimeout(r, 100));
    o.disconnect();
    return { load: Math.round(nav?.loadEventEnd ?? 0), cls };
  });
  const out: Finding[] = [];
  if (m.load > SLOW_MS) out.push({ kind: 'โหลดช้า', message: `โหลดเสร็จช้ากว่า ${SLOW_MS / 1000} วินาที`, detail: `ใช้เวลา ${(m.load / 1000).toFixed(1)} วินาที (วัดครั้งเดียว อาจแกว่งตามเครือข่าย)` });
  if (m.cls > POOR_CLS) out.push({ kind: 'หน้ากระตุก', message: `เนื้อหาขยับตอนโหลดเกินเกณฑ์ (CLS > ${POOR_CLS})`, detail: `CLS = ${m.cls.toFixed(2)}` });
  return out;
}

export async function checkImages(page: Page, alreadyReported: (url: string) => boolean): Promise<Finding[]> {
  const broken = await page.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth && i.checkVisibility()).map(i => {
    const raw = (i.getAttribute('src') ?? '').trim();
    // src ว่างหรือ "#" กลายเป็น URL ของหน้าเอง ถ้าใช้ URL จะนับแยกทุกหน้าทั้งที่เป็นรูปตัวเดียวกัน
    return { url: /^#?$/.test(raw) && !i.currentSrc.startsWith('data:') ? '' : i.currentSrc || i.src, el: `<img${i.id ? ` id="${i.id}"` : ''}${i.className ? ` class="${String(i.className).slice(0, 80)}"` : ''}>` };
  }));
  const seen = new Set<string>();
  return broken.filter(b => !alreadyReported(b.url)).map((b): Finding => ({ kind: 'รูปเสีย', message: b.url ? b.url.slice(0, 300) : `ไม่ได้ใส่ที่อยู่รูป ${b.el}` }))
    .filter(f => !seen.has(f.message) && seen.add(f.message));
}

export async function checkA11y(page: Page): Promise<Finding[]> {
  // legacy = ไม่เปิดแท็บใหม่ เพราะตอนสแกนบอทปิดแท็บที่โผล่มาทุกอัน
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => ({
    kind: 'การเข้าถึง', message: `[${v.impact}] ${v.id}: ${v.help}`,
    detail: `พบ ${v.nodes.length} จุดในหน้านี้ เช่น\n${v.nodes.slice(0, 3).map(n => `  ${n.target.join(' ')}`).join('\n')}\nวิธีแก้: ${v.helpUrl}`,
  }));
}
