import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { isAllowed, type Site } from './config.ts';

const TTL_MS = 15 * 60_000;
const shared = join(tmpdir(), 'bot-tester-cache');
/** ตอนสแกนทั้งเว็บ ไฟล์พวกนี้โหลดครั้งเดียวพอ (Playwright ปิด cache ของเบราว์เซอร์เมื่อมีการดัก request) */
const STATIC = /\.(m?js|css|json|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico)(\?|$)/i;

/**
 * ทุกเทสต์เปิดเบราว์เซอร์สะอาดจึงโหลดไฟล์เดิมใหม่หมด เว็บที่โหลดไฟล์ข้อมูลทีละร้อยจะโดนยิงหลายหมื่นครั้ง
 * ไฟล์ที่ตรงกับ reuseResponses จะโหลดจริงครั้งแรก แล้วใช้ซ้ำข้ามเทสต์ 15 นาที (เฉพาะที่ตอบสำเร็จ)
 */
export async function reuseResponses(context: BrowserContext, site: Site, scan = false) {
  const own = site.reuseResponses;
  if (!own && !scan) return;
  mkdirSync(shared, { recursive: true });
  // สแกนใช้ที่เก็บใหม่ทุกครั้ง แก้เว็บแล้วสแกนซ้ำต้องเห็นของใหม่
  const dir = scan ? mkdtempSync(join(shared, 'scan-')) : shared;
  await context.route(url => isAllowed(site, url.href) && (!!own?.test(url.href) || (scan && STATIC.test(url.pathname))), async route => {
    if (route.request().method() !== 'GET') return route.fallback();
    const file = join(dir, createHash('sha256').update(route.request().url()).digest('hex'));
    if (existsSync(file) && Date.now() - statSync(file).mtimeMs < TTL_MS) {
      const { contentType, body } = JSON.parse(readFileSync(file, 'utf8'));
      return route.fulfill({ contentType, body: Buffer.from(body, 'base64') });
    }
    try {
      const response = await route.fetch();
      const body = await response.body();
      if (response.ok()) {
        const tmp = `${file}.${process.pid}`; // เขียนแล้วค่อยเปลี่ยนชื่อ worker อื่นจะไม่อ่านไฟล์ครึ่งเดียว
        writeFileSync(tmp, JSON.stringify({ contentType: response.headers()['content-type'], body: body.toString('base64') }));
        renameSync(tmp, file);
      }
      await route.fulfill({ response, body });
    } catch { await route.abort().catch(() => undefined); } // หน้าถูกปิดระหว่างโหลด
  });
}

/** 429 แปลว่าบอทยิงถี่เกินไป ไม่ใช่บั๊กของเว็บ */
export class RateLimited extends Error {
  constructor(url: string) { super(`เว็บตอบ 429 (จำกัดการเรียก) ที่ ${url} บอทเรียกถี่เกินไป รอสักพักแล้วรันใหม่ หรือตั้ง reuseResponses ใน site.config.ts`); }
}
export function watchRateLimit(page: Page, site: Site) {
  const state: { hit?: RateLimited } = {};
  page.on('response', r => { if (r.status() === 429 && isAllowed(site, r.url())) state.hit ??= new RateLimited(r.url()); });
  return state;
}
