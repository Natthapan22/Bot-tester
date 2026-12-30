import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, selectors, type ElementHandle, type Page } from '@playwright/test';
import { bugId, type Bug } from './bugs.ts';
import type { Priority } from './cases.ts';
import { ROOT, isAllowed, missingEnv, siteUrl, type Site } from './config.ts';
import { seeded } from './data.ts';
import { isForbidden } from './forbidden.ts';
import { guardPage, login } from './fixtures.ts';
import { reuseResponses, watchRateLimit } from './polite.ts';
import { reportDir } from './results.ts';

const MOBILE_WIDTH = 390;

type Kind = 'หน้าขาว' | 'script error' | 'console error' | 'request 5xx' | 'request 4xx' | 'ล้นจอมือถือ';
const SEVERITY: Record<Kind, Priority> = { 'หน้าขาว': 'Critical', 'script error': 'High', 'request 5xx': 'High', 'console error': 'Medium', 'request 4xx': 'Medium', 'ล้นจอมือถือ': 'Medium' };
interface Problem { kind: Kind; message: string; url: string; steps: string[]; screenshot?: string; trace?: string }
export interface ExploreResult { startedAt: string; user?: string; pages: string[]; actions: number; skipped: string[]; problems: Problem[]; /** หน้าที่สำรวจไม่สำเร็จ */ failed: string[] }

/** ทุกอย่างที่บอกว่าปุ่มนี้ทำอะไร รวมข้อความของ dialog/ฟอร์มที่ครอบอยู่ ("ต้องการลบ? [ตกลง]") */
const describe = (el: ElementHandle<Element>) => el.evaluate(e => {
  const attr = (n: string) => e.getAttribute(n) ?? '';
  const by = attr('aria-labelledby').split(/\s+/).filter(Boolean).map(id => document.getElementById(id)?.textContent ?? '').join(' ');
  const name = [(e as HTMLElement).innerText, attr('value'), attr('aria-label'), by, attr('title'), ...[...e.querySelectorAll('img[alt]')].map(i => i.getAttribute('alt'))].filter(Boolean).join(' ').trim();
  const own = [name, e.id, attr('name'), attr('class'), attr('href'), attr('formaction'), attr('onclick'), ...[...e.attributes].filter(a => a.name.startsWith('data-') && a.value.length < 40).map(a => a.value)].join(' ');
  const box = e.closest('dialog, [role=dialog], [role=alertdialog], form');
  const around = box ? [(box as HTMLElement).innerText, box.getAttribute('aria-label'), box.getAttribute('action')].filter(Boolean).join(' ').slice(0, 1000) : '';
  return { label: name.replace(/\s+/g, ' ').slice(0, 60) || e.id || e.tagName.toLowerCase(), own, all: `${own} ${around}` };
});

/** ค่าขอบและค่าสุ่มที่จะลองทีละค่า ค่าสุดท้ายเป็นค่าปกติและค้างไว้ในช่องตอนกดปุ่ม */
function inputValues(type: string, key: string): string[] {
  const f = seeded(`explore${type}${key}`);
  switch (type) {
    case 'file': case 'hidden': case 'submit': case 'button': case 'image': case 'reset': case 'color': case 'range': return [];
    case 'number': return ['-1', '999999999', '1.5', '0', '1'];
    case 'email': return ['not-an-email', f.internet.email({ provider: 'example.com' })];
    case 'date': return ['1900-01-01', '2099-12-31', '2026-01-15'];
    case 'time': return ['00:00', '23:59'];
    case 'month': return ['1900-01', '2099-12'];
    case 'week': return ['2099-W01'];
    case 'datetime-local': return ['2099-12-31T23:59'];
    default: return ['ก'.repeat(500), `'"<>&;--`, '  ', '😀 ทดสอบ', f.person.fullName()];
  }
}

export async function explore(site: Site): Promise<number> {
  const cfg = site.explore;
  if (!cfg) throw new Error(`ยังไม่ได้ตั้ง explore ใน sites/${site.name}/site.config.ts (ห้ามเปิดกับ production ที่มีข้อมูลจริง)`);
  const missing = cfg.user ? missingEnv(site) : [];
  if (missing.length) throw new Error(`ยังไม่ได้ตั้งค่าใน .env: ${missing.join(', ')}`);

  const outDir = join(ROOT, 'test-results', `${site.name}-explore`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  selectors.setTestIdAttribute(site.testIdAttribute ?? 'data-testid');
  const ignore = (cfg.ignore ?? []).map(r => new RegExp(r));
  const result: ExploreResult = { startedAt: new Date().toISOString(), user: cfg.user, pages: [], actions: 0, skipped: [], problems: [], failed: [] };
  const seen = new Set<string>();
  const skipped = new Set<string>();

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL: site.baseURL });
    // กันหลุดไปเว็บนอก allowlist ไม่ว่าจะมาจากลิงก์ สคริปต์ หรือ redirect
    await context.route('**/*', route => {
      const r = route.request();
      return r.isNavigationRequest() && !r.frame().parentFrame() && !isAllowed(site, r.url()) ? route.abort() : route.continue();
    });
    await reuseResponses(context, site);
    await context.addInitScript('globalThis.__name ??= f => f'); // esbuild แทรก __name ในฟังก์ชันที่ส่งเข้าเบราว์เซอร์
    await context.tracing.start({ screenshots: true, snapshots: true });
    const page = guardPage(await context.newPage(), site);
    const limit = watchRateLimit(page, site);
    context.on('page', p => { if (p !== page) void p.close(); });
    page.on('dialog', d => void d.dismiss());

    let events: { kind: Kind; message: string }[] = [];
    page.on('pageerror', e => events.push({ kind: 'script error', message: e.message }));
    page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) events.push({ kind: 'console error', message: m.text().slice(0, 500) }); });
    page.on('response', r => {
      if (r.status() >= 400 && r.status() !== 429) events.push({ kind: r.status() >= 500 ? 'request 5xx' : 'request 4xx', message: `${r.status()} ${r.request().method()} ${r.url().split('?')[0]}` });
    });

    let fresh: Problem[] = [];
    const flush = async (steps: string[]) => {
      const batch = events;
      events = [];
      for (const e of batch) {
        const key = `${e.kind}|${e.message.replace(/\d+/g, '#')}`;
        if (seen.has(key) || ignore.some(r => r.test(e.message))) continue;
        seen.add(key);
        const screenshot = join(outDir, `problem-${seen.size}.png`);
        await page.screenshot({ path: screenshot }).catch(() => undefined);
        fresh.push({ ...e, url: page.url(), steps: [...steps], screenshot });
      }
    };
    const settle = () => page.waitForTimeout(400);
    const forbidden = (d: { label: string; all: string }) => {
      const no = isForbidden(d.all, cfg.forbidden);
      if (no) skipped.add(d.label);
      return no;
    };

    if (cfg.user) await login(page, site, cfg.user);
    events = [];
    const intro = cfg.user ? [`ล็อกอินด้วยผู้ใช้ "${cfg.user}"`] : [];

    const queue: { url: string; depth: number }[] = [];
    const queued = new Set<string>(), visits = new Map<string, number>();
    const enqueue = (raw: string, depth: number) => {
      const url = raw.replace(/#$/, '');
      if (depth > cfg.maxDepth || queued.has(url) || !isAllowed(site, url) || !url.startsWith(siteUrl(site)) || isForbidden(url, cfg.forbidden)) return;
      queued.add(url);
      queue.push({ url, depth });
    };
    // เลือกหน้าที่รูปแบบ URL ยังถูกดูน้อยที่สุดก่อน ไม่ให้หน้ารายละเอียดนับร้อยกินโควตาหมด
    const pattern = (url: string) => url.replace(/[^/]*$/, '');
    const next = () => {
      const count = (q: { url: string }) => visits.get(pattern(q.url)) ?? 0;
      const best = queue.reduce((a, b) => (count(b) < count(a) ? b : a));
      queue.splice(queue.indexOf(best), 1);
      visits.set(pattern(best.url), count(best) + 1);
      return best;
    };
    [siteUrl(site), ...site.pages.filter(p => !p.user || cfg.user).map(p => siteUrl(site, p.path))].forEach(u => enqueue(u, 0));

    while (queue.length && result.pages.length < cfg.maxPages) {
      const { url, depth } = next();
      const steps = [...intro, `เปิด ${url}`];
      fresh = [];
      await context.tracing.startChunk();
      result.pages.push(url);
      console.log(`  [${result.pages.length}/${cfg.maxPages}] ${url}`);
      const reopen = async () => { await page.goto(url); await page.waitForLoadState('load'); await settle(); };
      try {
        await reopen();
        const blank = await page.evaluate(() => !document.body?.innerText.trim() && !document.querySelector('img, svg, canvas, video, iframe'));
        if (blank) events.push({ kind: 'หน้าขาว', message: `หน้า ${url} ไม่มีเนื้อหา` });
        await flush(steps);

        const desktop = page.viewportSize()!;
        await page.setViewportSize({ width: MOBILE_WIDTH, height: 844 });
        await settle();
        const over = await page.evaluate(() => {
          const width = document.documentElement.clientWidth, extra = document.documentElement.scrollWidth - width;
          if (extra <= 1) return null;
          const worst = [...document.body.querySelectorAll('*')].map(e => ({ e, right: e.getBoundingClientRect().right })).sort((a, b) => b.right - a.right)[0];
          return { extra, el: worst ? `<${worst.e.tagName.toLowerCase()}${worst.e.className && typeof worst.e.className === 'string' ? ` class="${worst.e.className}"` : ''}>` : '' };
        });
        if (over) events.push({ kind: 'ล้นจอมือถือ', message: `หน้า ${url} กว้างเกินจอ ${MOBILE_WIDTH}px อยู่ ${over.extra}px จาก ${over.el}` });
        await flush([...steps, `ย่อจอเหลือกว้าง ${MOBILE_WIDTH}px`]);
        await page.setViewportSize(desktop);

        for (const h of await page.locator('a[href]').elementHandles()) {
          const d = await describe(h as ElementHandle<Element>);
          const href = await h.evaluate(a => (a as HTMLAnchorElement).href);
          if (/^https?:/.test(href) && !(isForbidden(d.own, cfg.forbidden) && skipped.add(d.label))) enqueue(href, depth + 1);
        }

        steps.push(...await fillInputs(page, result));
        await flush(steps);

        const clicked = new Set<string>();
        for (let n = 0; n < cfg.maxActions; n++) {
          let target: { el: ElementHandle<Element>; d: Awaited<ReturnType<typeof describe>> } | undefined;
          for (const h of await page.getByRole('button').elementHandles()) {
            const el = h as ElementHandle<Element>;
            const d = await describe(el).catch(() => null);
            if (!d || clicked.has(d.own) || !(await el.isVisible()) || !(await el.isEnabled())) continue;
            clicked.add(d.own);
            if (forbidden(d)) continue;
            target = { el, d };
            break;
          }
          if (!target) break;
          const before = page.url();
          const step = `กดปุ่ม "${target.d.label}"`;
          if (!await target.el.click({ timeout: 2000 }).then(() => true, () => false)) continue; // ถูกบังหรือหายไป
          result.actions++;
          steps.push(step);
          await settle();
          await flush(steps);
          if (page.url() !== before) {
            enqueue(page.url(), depth + 1);
            await reopen();
            steps.splice(intro.length, Infinity, `เปิด ${url}`);
            events = [];
          }
        }
      } catch (e) {
        result.failed.push(`${url}: ${String(e).split('\n')[0]}`);
        console.warn(`  สำรวจหน้านี้ไม่สำเร็จ: ${String(e).split('\n')[0]}`);
      }
      if (fresh.length) {
        const trace = join(outDir, `page-${result.pages.length}-trace.zip`);
        await context.tracing.stopChunk({ path: trace });
        fresh.forEach(p => { p.trace = trace; });
        result.problems.push(...fresh);
      } else await context.tracing.stopChunk();
      if (limit.hit) {
        result.failed.push(limit.hit.message);
        console.warn(`  หยุดสำรวจ: ${limit.hit.message}`);
        break;
      }
    }
    await context.close();
  } finally { await browser.close(); }

  result.skipped = [...skipped];
  mkdirSync(reportDir(site), { recursive: true });
  writeFileSync(join(reportDir(site), 'explore.json'), JSON.stringify(result, null, 2));
  const bugs = bugsFromExplore(site, result);
  console.log(`สำรวจ ${result.pages.length} หน้า ทำ ${result.actions} ครั้ง พบปัญหา ${bugs.length} รายการ${result.skipped.length ? ` ไม่กดปุ่มต้องห้าม: ${result.skipped.join(', ')}` : ''}`);
  for (const b of bugs) console.log(`  [${b.severity}] ${b.title}${b.known ? ' (รู้อยู่แล้ว)' : ''}`);
  if (result.failed.length) console.warn(`สำรวจไม่สำเร็จ ${result.failed.length} หน้า ผลจึงไม่ครบ`);
  return result.failed.length || bugs.some(b => !b.known) ? 1 : 0;
}

async function fillInputs(page: Page, result: ExploreResult): Promise<string[]> {
  const steps: string[] = [];
  let n = result.actions;
  for (const h of await page.locator('input, textarea, select').elementHandles()) {
    if (!await h.isVisible() || !await h.isEnabled()) continue;
    const { tag, type, label, options } = await (h as ElementHandle<Element>).evaluate(e => {
      const i = e as HTMLInputElement;
      return { tag: e.tagName, type: i.type, label: i.labels?.[0]?.innerText.trim().slice(0, 40) || i.getAttribute('aria-label') || i.placeholder || i.name || i.id || i.type, options: e instanceof HTMLSelectElement ? e.options.length : 0 };
    });
    let done: string | undefined;
    try {
      if (tag === 'SELECT') { if (options) { await h.selectOption({ index: n % options }); done = `เลือกตัวเลือกที่ ${n % options + 1} ใน "${label}"`; } }
      else if (type === 'checkbox' || type === 'radio') { await h.click({ timeout: 2000 }); done = `กด "${label}"`; }
      else {
        const values = inputValues(type, label);
        for (const v of values) await h.fill(v, { timeout: 2000 });
        if (values.length) done = `กรอก "${label}" ทีละค่า: ${values.map(v => (v.length > 40 ? `${v.slice(0, 5)}... (${v.length} ตัว)` : `"${v}"`)).join(', ')}`;
      }
    } catch { /* ช่องอ่านอย่างเดียวหรือถูกบัง */ }
    if (done) { steps.push(done); result.actions++; n++; }
  }
  await page.waitForTimeout(200);
  return steps;
}

export function readExplore(site: Site): ExploreResult | null {
  const file = join(reportDir(site), 'explore.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

export function bugsFromExplore(site: Site, r: ExploreResult): Bug[] {
  return r.problems.map(p => {
    const id = bugId(site, `explore|${p.kind}|${p.message.replace(/\d+/g, '#')}`);
    return {
      id, title: `${p.kind}: ${p.message.split('\n')[0].slice(0, 120)}`, severity: SEVERITY[p.kind], source: 'explore', caseIds: [],
      steps: p.steps, url: p.url, actual: p.message, where: [p.kind === 'ล้นจอมือถือ' ? `Chromium จอกว้าง ${MOBILE_WIDTH}px` : 'Chromium (Desktop)'],
      expected: { 'หน้าขาว': 'หน้าแสดงเนื้อหา', 'ล้นจอมือถือ': 'เนื้อหาพอดีกับความกว้างจอ ไม่ต้องเลื่อนแนวนอน' }[p.kind as string] ?? 'ไม่มี error ระหว่างใช้งาน',
      evidence: [{ name: 'screenshot', path: p.screenshot ?? '' }, { name: 'trace', path: p.trace ?? '' }],
      known: site.knownIssues?.[id],
    };
  });
}
