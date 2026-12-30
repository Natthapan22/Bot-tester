import type { APIRequestContext } from '@playwright/test';
import { isAllowed, siteUrl, type Site } from './config.ts';
import { isForbiddenLink } from './forbidden.ts';
import { throttle } from './throttle.ts';

const FILE = /\.(pdf|zip|rar|7z|gz|docx?|xlsx?|pptx?|csv|mp[34]|mov|avi|webm|wav|png|jpe?g|gif|svg|webp|avif|ico|txt|xml|json|apk|dmg|exe|ics)$/i;
/** ลิงก์ที่แค่เปิดก็เปลี่ยนข้อมูล (พบบ่อยใน WordPress/WooCommerce) */
const ACTION = /[?&](\w*action|\w*nonce|add[-_]?to[-_]?cart|remove_item|undo_item|replytocom)=/i;
/** พารามิเตอร์ที่บอกว่าเป็นคนละหน้า นอกนั้นถือเป็นตัวกรองหรือการเรียงของหน้าเดิม */
const IDENTITY = /^(?!per_?page$)(\w*(id|page)|p|paged|post|product|item|slug|name|code|sku|cat|category|tag|v|view|tab|route|section)$/i;
/** ตัวกรองของหน้าเดียวกันผสมกันได้ไม่รู้จบ เปิดเป็นตัวอย่างเท่านี้ */
const VARIANTS_PER_PAGE = 3;
const TRACKING = /^(utm_\w+|fbclid|gclid|msclkid|_ga)$/i;

/** ทำ URL ของหน้าเดียวกันให้เหมือนกัน คืน null ถ้าไม่ควรเปิด */
export function normalizeUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || ACTION.test(u.search)) return null;
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  if (u.search) u.searchParams.sort(); // ?a=1&b=2 กับ ?&b=2&a=1 คือหน้าเดียวกัน
  if (!/^#!?\//.test(u.hash)) u.hash = ''; // #section เป็นหน้าเดิม แต่ #/route ของ SPA เป็นคนละหน้า
  return u.href;
}

/** คิวหน้าที่จะเปิด สลับไปตาม "แบบ" ของหน้า สินค้าร้อยชิ้นจึงไม่กินโควตาจนไม่ถึงหน้าอื่น */
export class PageQueue {
  readonly found = new Set<string>();
  private queue: { url: string; depth: number; from?: string }[] = [];
  private children = new Map<string, Set<string>>();
  private opened: string[] = [];
  private variants = new Map<string, number>();
  /** ลิงก์ตัวกรองที่ไม่ได้เปิดเพราะมีตัวอย่างพอแล้ว */
  readonly filtered = new Set<string>();

  constructor(private site: Site, private maxDepth: number, private forbidden: string[] = []) {}

  /** @returns 'page' เข้าคิวแล้วหรือรู้จักอยู่แล้ว, 'file' ไม่ใช่หน้าเว็บ, null ไม่อยู่ในขอบเขต */
  add(raw: string, depth: number, from?: string): 'page' | 'file' | null {
    const url = normalizeUrl(raw);
    if (!url || !isAllowed(this.site, url) || !url.startsWith(siteUrl(this.site)) || isForbiddenLink('', url, this.forbidden)) return null;
    if (FILE.test(new URL(url).pathname)) return 'file';
    if (depth > this.maxDepth || this.found.has(url) || this.filtered.has(url)) return 'page';
    const u = new URL(url);
    if (u.search && ![...u.searchParams.keys()].some(k => IDENTITY.test(k))) {
      const page = u.origin + u.pathname, n = this.variants.get(page) ?? 0;
      if (n >= VARIANTS_PER_PAGE) { this.filtered.add(url); return 'page'; }
      this.variants.set(page, n + 1);
    }
    this.found.add(url);
    this.queue.push({ url, depth, from });
    let prefix = '';
    for (const s of this.parts(url)) {
      if (!this.children.has(prefix)) this.children.set(prefix, new Set());
      this.children.get(prefix)!.add(s);
      prefix += `/${s}`;
    }
    return 'page';
  }

  get pending() { return this.queue.map(q => q.url); }

  next() {
    if (!this.queue.length) return undefined;
    const counts = new Map<string, number>();
    for (const u of this.opened) { const t = this.template(u); counts.set(t, (counts.get(t) ?? 0) + 1); }
    let best = 0, score = Infinity;
    this.queue.forEach((q, i) => { const n = (counts.get(this.template(q.url)) ?? 0) + q.depth / 1000; if (n < score) { best = i; score = n; } });
    const [q] = this.queue.splice(best, 1);
    this.opened.push(q.url);
    return q;
  }

  private parts(url: string) { return url.slice(siteUrl(this.site).length).split(/[/?&#=]+/).filter(Boolean); }
  /** product/1, product/2, ... เกิน 5 แบบ ถือเป็น product/* */
  private template(url: string) {
    let prefix = '';
    return this.parts(url).map(s => { const many = (this.children.get(prefix)?.size ?? 0) > 5; prefix += `/${s}`; return many ? '*' : s; }).join('/');
  }
}

/** หน้าที่ไม่มีลิงก์ถึงแต่อยู่ใน sitemap */
export async function sitemapUrls(request: APIRequestContext, site: Site): Promise<string[]> {
  const read = async (url: string) => {
    if (!isAllowed(site, url)) return '';
    await throttle(url);
    try { const r = await request.get(url, { timeout: 15_000 }); return r.ok() ? await r.text() : ''; } catch { return ''; }
  };
  const robots = await read(new URL('/robots.txt', site.baseURL).href);
  const todo = [...new Set([...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]).concat(siteUrl(site, 'sitemap.xml')))];
  const urls = new Set<string>();
  for (let i = 0; i < todo.length && i < 20 && urls.size < 5000; i++) {
    const xml = await read(todo[i]);
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/gi)].map(m => m[1].replaceAll('&amp;', '&'));
    if (/<sitemapindex/i.test(xml)) locs.forEach(l => { if (!todo.includes(l)) todo.push(l); });
    else locs.forEach(l => urls.add(l));
  }
  return [...urls];
}

export interface BrokenLink { url: string; from: string; reason: string }

/** เช็กลิงก์ที่ไม่ได้เปิดเป็นหน้า: ไฟล์ หน้าที่เกินโควตา และเว็บนอก (ขอครั้งเดียวต่อลิงก์) */
export async function checkLinks(request: APIRequestContext, site: Site, links: Map<string, string>, max: number) {
  const broken: BrokenLink[] = [];
  let checked = 0;
  const todo = [...links].slice(0, max);
  const worker = async () => {
    for (let item = todo.shift(); item; item = todo.shift()) {
      const [url, from] = item;
      const inside = isAllowed(site, url);
      await throttle(url);
      checked++;
      try {
        const res = await request.get(url, { timeout: 15_000, maxRedirects: 5 });
        // เว็บนอกมักกันบอทด้วย 401/403/429/5xx จึงไม่นับว่าเสีย
        if (inside ? res.status() >= 400 && res.status() !== 429 : [404, 410].includes(res.status())) broken.push({ url, from, reason: String(res.status()) });
        await res.dispose();
      } catch (e) { if (/ENOTFOUND/.test(String(e))) broken.push({ url, from, reason: 'ไม่มีเว็บนี้' }); }
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker)); // throttle คุมไม่ให้เกิน 1 ครั้ง/วินาทีต่อเว็บอยู่แล้ว
  return { broken, checked, skipped: Math.max(0, links.size - max) };
}
