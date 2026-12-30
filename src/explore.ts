import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, selectors, type ElementHandle, type Page } from '@playwright/test';
import { bugId, type Bug } from './bugs.ts';
import type { Priority } from './cases.ts';
import { ROOT, isAllowed, missingEnv, siteUrl, type Site } from './config.ts';
import { seeded } from './data.ts';
import { isForbidden, isForbiddenLink } from './forbidden.ts';
import { guardPage, login } from './fixtures.ts';
import { MOBILE_WIDTH, checkA11y, checkImages, checkMobile, checkSpeed, isBlank, scrollThrough, type Finding } from './page-checks.ts';
import { reuseResponses, watchRateLimit } from './polite.ts';
import { reportDir } from './results.ts';
import { PageQueue, checkLinks, normalizeUrl, sitemapUrls } from './site-map.ts';

type Kind = Finding['kind'] | 'หน้าขาว' | 'script error' | 'console error' | 'request 5xx' | 'request 4xx' | 'ลิงก์เสีย';
const SEVERITY: Record<Kind, Priority> = {
  'หน้าขาว': 'Critical', 'script error': 'High', 'request 5xx': 'High', 'ลิงก์เสีย': 'Medium', 'รูปเสีย': 'Medium', 'console error': 'Medium', 'request 4xx': 'Medium',
  'ล้นจอมือถือ': 'Medium', 'การเข้าถึง': 'Medium', 'โหลดช้า': 'Medium', 'หน้ากระตุก': 'Low',
};
const EXPECTED: Partial<Record<Kind, string>> = {
  'หน้าขาว': 'หน้าแสดงเนื้อหา', 'ล้นจอมือถือ': 'เนื้อหาพอดีกับความกว้างจอ ไม่ต้องเลื่อนแนวนอน', 'ลิงก์เสีย': 'ลิงก์เปิดหน้าที่มีอยู่จริง', 'รูปเสีย': 'รูปแสดงผล',
  'การเข้าถึง': 'ผ่านเกณฑ์ WCAG 2 A/AA', 'โหลดช้า': 'หน้าโหลดเสร็จภายใน 5 วินาที', 'หน้ากระตุก': 'เนื้อหาไม่ขยับระหว่างโหลด',
};
export interface Problem {
  kind: Kind; message: string; detail?: string; url: string; steps: string[]; screenshot?: string; trace?: string;
  /** เกิดจากบริการภายนอก เช่น โฆษณา สถิติ */
  thirdParty?: boolean;
  /** ทุกหน้าที่เจอปัญหาเดียวกัน */
  pages: string[];
}
export interface PageInfo { url: string; title: string; problems: number; note?: string }
export interface ExploreResult {
  mode: 'explore' | 'scan'; startedAt: string; finishedAt?: string; user?: string; interact: boolean;
  pages: string[]; info: PageInfo[]; actions: number; skipped: string[]; problems: Problem[];
  /** หน้าที่สำรวจไม่สำเร็จ */ failed: string[];
  /** หน้าที่พบแล้วแต่ยังไม่ได้เปิดเพราะครบโควตา */ pending: string[];
  linksChecked: number; linksSkipped: number; /** ลิงก์ตัวกรองของหน้าเดิมที่ไม่ได้เปิด */ filtered: number;
}
/** ปัญหาเดียวกันต้องได้ key เดียวกันทุกหน้าและทุกรอบ ตัวเลขในข้อความ error ไม่นับ แต่ในที่อยู่รูป/ลิงก์นับ */
const keyOf = (p: Pick<Problem, 'kind' | 'message'>) =>
  `${p.kind}|${['รูปเสีย', 'ลิงก์เสีย', 'หน้าขาว'].includes(p.kind) ? p.message : p.message.replace(/\d+/g, '#')}`;
interface CrawlConfig { maxDepth: number; maxPages: number; maxActions: number; user?: string; forbidden: string[]; ignore: string[] }

const SCAN_TABS = 3;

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

/** เดินสำรวจตามที่ตั้งใน site.config.ts กดปุ่มและส่งฟอร์มจริง */
export async function explore(site: Site): Promise<number> {
  const c = site.explore;
  if (!c) throw new Error(`ยังไม่ได้ตั้ง explore ใน sites/${site.name}/site.config.ts (ห้ามเปิดกับ production ที่มีข้อมูลจริง)`);
  const result = await crawl(site, { ...c, forbidden: c.forbidden ?? [], ignore: c.ignore ?? [] }, 'explore', saveExplore);
  saveExplore(site, result);
  return printResult(site, result);
}

export function saveExplore(site: Site, result: ExploreResult) {
  mkdirSync(reportDir(site), { recursive: true });
  writeFileSync(join(reportDir(site), 'explore.json'), JSON.stringify(result, null, 2));
}

export function printResult(site: Site, result: ExploreResult): number {
  const bugs = bugsFromExplore(site, result);
  console.log(`สำรวจ ${result.pages.length} หน้า${result.interact ? ` กดและกรอก ${result.actions} ครั้ง` : ''} พบปัญหา ${bugs.length} รายการ${result.skipped.length ? ` ไม่กดปุ่มต้องห้าม: ${result.skipped.join(', ')}` : ''}`);
  for (const b of bugs) console.log(`  [${b.severity}] ${b.title}${b.known ? ' (รู้อยู่แล้ว)' : ''}`);
  if (result.failed.length) console.warn(`เปิดไม่สำเร็จ ${result.failed.length} หน้า ผลจึงไม่ครบ`);
  return result.failed.length || bugs.some(b => !b.known) ? 1 : 0;
}

/**
 * ไล่เปิดทีละหน้าจากหน้าแรกและลิงก์ที่พบ
 * mode 'scan' เพิ่ม: หาหน้าจาก sitemap, ตรวจรูป/การเข้าถึง/ความเร็วทุกหน้า และเช็กลิงก์ที่เหลือ
 */
export async function crawl(site: Site, cfg: CrawlConfig, mode: ExploreResult['mode'], onStop: (site: Site, r: ExploreResult) => void): Promise<ExploreResult> {
  const scan = mode === 'scan';
  const missing = cfg.user ? missingEnv(site) : [];
  if (missing.length) throw new Error(`ยังไม่ได้ตั้งค่าใน .env: ${missing.join(', ')}`);

  const outDir = join(ROOT, 'test-results', `${site.name}-explore`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  selectors.setTestIdAttribute(site.testIdAttribute ?? 'data-testid');
  const ignore = cfg.ignore.map(r => new RegExp(r));
  const result: ExploreResult = { mode, startedAt: new Date().toISOString(), user: cfg.user, interact: cfg.maxActions > 0, pages: [], info: [], actions: 0, skipped: [], problems: [], failed: [], pending: [], linksChecked: 0, linksSkipped: 0, filtered: 0 };
  const known = new Map<string, Problem>();
  const skipped = new Set<string>();
  const queue = new PageQueue(site, cfg.maxDepth, cfg.forbidden);
  const sync = () => { result.skipped = [...skipped]; result.pending = queue.pending; result.filtered = queue.filtered.size; };

  // กดหยุดกลางทางต้องได้ผลเท่าที่สแกนไปแล้ว
  const interrupted = () => {
    sync();
    const done = new Set(result.info.map(i => i.url)); // หน้าที่เปิดค้างอยู่ยังตรวจไม่จบ
    result.pending.unshift(...result.pages.filter(u => !done.has(u)));
    result.pages = result.pages.filter(u => done.has(u));
    onStop(site, result);
    process.exit(143);
  };
  process.once('SIGTERM', interrupted).once('SIGINT', interrupted);

  const browser = await chromium.launch({ handleSIGTERM: false, handleSIGINT: false });
  try {
    const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL: site.baseURL, reducedMotion: scan ? 'reduce' : undefined });
    const wentOutside = new Set<Page>();
    // กันหลุดไปเว็บนอก allowlist ไม่ว่าจะมาจากลิงก์ สคริปต์ หรือ redirect
    await context.route('**/*', route => {
      const r = route.request();
      if (!r.isNavigationRequest() || r.frame().parentFrame() || isAllowed(site, r.url())) return route.continue();
      wentOutside.add(r.frame().page());
      return route.abort();
    });
    await reuseResponses(context, site, scan);
    await context.addInitScript('globalThis.__name ??= f => f'); // esbuild แทรก __name ในฟังก์ชันที่ส่งเข้าเบราว์เซอร์
    // กดปุ่มหรือล็อกอินอยู่ต้องทำทีละแท็บ ไม่งั้นแต่ละแท็บเปลี่ยนสถานะของกันและกัน
    const tabs = scan && !cfg.maxActions && !cfg.user ? SCAN_TABS : 1;
    const tracing = tabs === 1; // trace บันทึกรวมทั้งเบราว์เซอร์ แยกแท็บไม่ได้
    if (tracing) await context.tracing.start({ screenshots: true, snapshots: true });
    const mine = new Set<Page>();
    context.on('page', p => { setTimeout(() => { if (!mine.has(p)) void p.close().catch(() => undefined); }, 200); });
    const badUrls = new Set<string>();
    const others = new Map<string, string>(); // ลิงก์ที่ไม่ได้เปิดเป็นหน้า -> หน้าที่พบ
    const texts = new Map<string, string>();
    const intro = cfg.user ? [`ล็อกอินด้วยผู้ใช้ "${cfg.user}"`] : [];
    let limited: Error | undefined;
    let busy = 0;

    [siteUrl(site), ...site.pages.filter(p => !p.user || cfg.user).map(p => siteUrl(site, p.path))].forEach(u => queue.add(u, 0));
    if (scan) {
      const urls = await sitemapUrls(context.request, site);
      urls.forEach(u => { if (URL.canParse(u) && isForbiddenLink('', u, cfg.forbidden)) skipped.add(u); else queue.add(u, 1, 'sitemap.xml'); });
      console.log(`sitemap: ${urls.length ? `พบ ${urls.length} หน้า` : 'ไม่มี ไล่จากลิงก์อย่างเดียว'}`);
    }

    const tab = async () => {
      const page = guardPage(await context.newPage(), site);
      mine.add(page);
      const limit = watchRateLimit(page, site);
      page.on('dialog', d => void d.dismiss());

      let events: (Pick<Problem, 'kind' | 'message' | 'detail' | 'thirdParty'> & { steps?: string[] })[] = [];
      let current: { url: string; from?: string } = { url: site.baseURL };
      page.on('pageerror', e => events.push({ kind: 'script error', message: e.message }));
      page.on('console', m => {
        if (m.type() !== 'error' || /^Failed to load resource/.test(m.text())) return;
        const src = m.location().url;
        events.push({ kind: 'console error', message: m.text().slice(0, 500), detail: src ? `จาก ${src}` : undefined, thirdParty: /^https?:/.test(src) && !isAllowed(site, src) });
      });
      page.on('response', r => {
        if (r.status() < 400 || r.status() === 429) return;
        badUrls.add(r.url());
        const q = r.request();
        const main = q.isNavigationRequest() && q.frame() === page.mainFrame();
        if (main && scan && r.status() < 500) {
          events.push({ kind: 'ลิงก์เสีย', message: `${r.status()} ${r.url()}`, detail: current.from ? `พบลิงก์นี้ที่หน้า ${current.from}` : undefined, steps: current.from ? [...intro, `เปิด ${current.from}`, `กดลิงก์ไป ${r.url()}`] : undefined });
        } else events.push({ kind: r.status() >= 500 ? 'request 5xx' : 'request 4xx', message: `${r.status()} ${q.method()} ${r.url().split('?')[0]}`, thirdParty: !isAllowed(site, r.url()) });
      });

      let fresh: Problem[] = [];
      let hits = 0; // ปัญหาในหน้านี้ รวมที่เคยเจอในหน้าอื่นแล้ว
      const flush = async (steps: string[]) => {
        const batch = events;
        events = [];
        for (const { steps: own, ...e } of batch) {
          if (ignore.some(r => r.test(e.message))) continue;
          const key = keyOf(e);
          const old = known.get(key);
          if (old) {
            if (!old.pages.includes(current.url)) { old.pages.push(current.url); hits++; }
            continue;
          }
          const screenshot = join(outDir, `problem-${known.size + 1}.png`);
          const problem: Problem = { ...e, url: page.url(), steps: own ?? [...steps], screenshot, pages: [current.url] };
          known.set(key, problem); // ก่อน await: แท็บอื่นที่เจอพร้อมกันต้องรวมเข้าตัวนี้
          await page.screenshot({ path: screenshot }).catch(() => undefined);
          fresh.push(problem);
          result.problems.push(problem);
          hits++;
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

      /** @returns หมายเหตุ ถ้าหน้านี้ไม่ต้องตรวจต่อ */
      const inspect = async (url: string, depth: number, steps: string[]): Promise<string | undefined> => {
        let loads = 0;
        const count = () => { loads++; };
        page.on('domcontentloaded', count);
        const reopen = async () => { await page.goto(url); await page.waitForLoadState('load'); await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined); await settle(); };
        let res;
        try { res = await page.goto(url); await page.waitForLoadState('load'); } finally { page.off('domcontentloaded', count); }
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined);
        await settle();
        if (scan && res && res.status() >= 400) { await flush(steps); return `ตอบ ${res.status()}`; }

        const landed = normalizeUrl(page.url());
        if (scan && landed && landed !== url) {
          if (result.pages.includes(landed)) { events = []; return `ไปที่ ${landed} ซึ่งสแกนแล้ว`; }
          queue.add(landed, depth, url);
        }
        if (await isBlank(page)) { events.push({ kind: 'หน้าขาว', message: `หน้า ${url} ไม่มีเนื้อหา` }); await flush(steps); return undefined; }
        if (scan && loads) events.push(...await checkSpeed(page));
        await flush(steps);
        if (scan) { await scrollThrough(page); await settle(); events.push(...await checkImages(page, u => badUrls.has(u))); await flush([...steps, 'เลื่อนลงจนสุด']); }

        for (const h of await page.locator('a[href]').elementHandles()) {
          const d = await describe(h as ElementHandle<Element>).catch(() => null);
          if (!d) continue;
          const href = await h.evaluate(a => (a as HTMLAnchorElement).href);
          if (!/^https?:/.test(href)) continue;
          if (isAllowed(site, href) && isForbiddenLink(d.label, href, cfg.forbidden)) { skipped.add(d.label); continue; }
          const link = normalizeUrl(href);
          if (link && queue.add(link, depth + 1, url) !== 'page' && !others.has(link)) others.set(link, url);
        }

        events.push(...await checkMobile(page));
        await flush([...steps, `ย่อจอเหลือกว้าง ${MOBILE_WIDTH}px`]);

        if (scan) {
          // หลาย URL เปิดเนื้อหาเดียวกัน (เช่น #/บท/หัวข้อ) ไม่ต้องตรวจส่วนที่เหลือซ้ำ
          const text = (await page.locator('body').innerText()).trim();
          const same = texts.get(text);
          if (same && text.length > 200) return `เนื้อหาเหมือน ${same}`;
          texts.set(text, url);
          events.push(...await checkA11y(page));
          await flush([...steps, 'สแกนด้วย axe']);
        }
        if (!cfg.maxActions) return undefined;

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
          if (!await target.el.click({ timeout: 2000 }).then(() => true, () => false)) continue; // ถูกบังหรือหายไป
          result.actions++;
          steps.push(`กดปุ่ม "${target.d.label}"`);
          await settle();
          await flush(steps);
          if (page.url() !== before) {
            queue.add(page.url(), depth + 1, url);
            await reopen();
            steps.splice(intro.length, Infinity, `เปิด ${url}`);
            events = [];
          }
        }
        return undefined;
      };

      while (!limited && result.pages.length < cfg.maxPages) {
        const item = queue.next();
        if (!item) {
          if (!busy) break;
          await page.waitForTimeout(200); // แท็บอื่นอาจเจอหน้าใหม่
          continue;
        }
        busy++;
        const { url, depth, from } = item;
        current = { url, from };
        fresh = [];
        hits = 0;
        wentOutside.delete(page);
        let note: string | undefined;
        if (tracing) await context.tracing.startChunk();
        result.pages.push(url);
        console.log(`  [${result.pages.length}] ${url} (เหลือในคิว ${queue.pending.length})`);
        try { note = await inspect(url, depth, [...intro, `เปิด ${url}`]); } catch (e) {
          const reason = String(e).split('\n')[0];
          if (wentOutside.has(page)) note = 'พาไปเว็บนอก ไม่ตามไป';
          else if (/Download is starting/.test(reason)) note = 'เป็นไฟล์ดาวน์โหลด';
          else {
            note = 'เปิดไม่สำเร็จ';
            result.failed.push(`${url}: ${reason}`);
            console.warn(`  เปิดหน้านี้ไม่สำเร็จ: ${reason}`);
          }
          await flush([...intro, `เปิด ${url}`]).catch(() => undefined);
        }
        result.info.push({ url, title: await page.title().catch(() => ''), problems: hits, note });
        if (tracing && fresh.length) {
          const trace = join(outDir, `page-${result.pages.length}-trace.zip`);
          await context.tracing.stopChunk({ path: trace });
          fresh.forEach(p => { p.trace = trace; });
        } else if (tracing) await context.tracing.stopChunk();
        busy--;
        if (limit.hit && !limited) {
          limited = limit.hit;
          result.failed.push(limit.hit.message);
          console.warn(`  หยุดสำรวจ: ${limit.hit.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: tabs }, tab));

    if (scan && !limited) {
      const links = new Map([...others].filter(([u]) => !ignore.some(r => r.test(u))));
      console.log(`เช็กลิงก์ที่เหลือ ${links.size} ลิงก์ (ไฟล์และเว็บนอก)`);
      const r = await checkLinks(context.request, site, links, 200);
      result.linksChecked = r.checked;
      result.linksSkipped = r.skipped;
      for (const l of r.broken) result.problems.push({ kind: 'ลิงก์เสีย', message: `${l.reason} ${l.url}`, detail: `พบลิงก์นี้ที่หน้า ${l.from}`, url: l.from, steps: [...intro, `เปิด ${l.from}`, `กดลิงก์ไป ${l.url}`], pages: [l.from] });
    }
    await context.close();
  } finally {
    process.off('SIGTERM', interrupted).off('SIGINT', interrupted);
    await browser.close();
  }
  sync();
  result.finishedAt = new Date().toISOString();
  return result;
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
    const id = bugId(site, `explore|${keyOf(p)}`);
    const pages = p.pages ?? [p.url]; // ไฟล์จากเวอร์ชันก่อน
    return {
      id, title: `${p.kind}: ${p.message.split('\n')[0].slice(0, 120)}${p.thirdParty ? ' (บริการภายนอก)' : ''}`, severity: p.thirdParty ? 'Low' : SEVERITY[p.kind],
      source: r.mode === 'scan' ? 'สแกนทั้งเว็บ' : 'explore', caseIds: [], steps: p.steps, url: p.url, expected: EXPECTED[p.kind] ?? 'ไม่มี error ระหว่างใช้งาน',
      actual: [p.message, p.detail, pages.length > 1 ? `พบทั้งหมด ${pages.length} หน้า:\n${pages.slice(0, 20).map(u => `  ${u}`).join('\n')}${pages.length > 20 ? '\n  ...' : ''}` : ''].filter(Boolean).join('\n\n'),
      where: [p.kind === 'ล้นจอมือถือ' ? `Chromium จอกว้าง ${MOBILE_WIDTH}px` : 'Chromium (Desktop)'],
      evidence: [{ name: 'screenshot', path: p.screenshot ?? '' }, { name: 'trace', path: p.trace ?? '' }],
      known: site.knownIssues?.[id],
    };
  });
}
