import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import dotenv from 'dotenv';
import type { ZodType } from 'zod';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
dotenv.config({ path: join(ROOT, '.env'), quiet: true });

/** ที่อยู่ของ sites/ (selftest ชี้ไปที่อื่นได้) */
export const SITES_DIR = resolve(ROOT, process.env.BOT_SITES_DIR ?? 'sites');

export interface PageDef {
  /** ใช้ใน test case ID เช่น login -> TC-SD-SMOKE-LOGIN */
  key: string;
  /** path ต่อจาก baseURL เช่น 'inventory.html' หรือ '#/lesson/x' */
  path: string;
  /** element ที่ต้องเห็นเมื่อหน้าโหลดเสร็จ */
  ready: (page: Page) => Locator;
  /** key ใน users ถ้าต้องล็อกอินก่อน */
  user?: string;
  smoke?: boolean;
  a11y?: boolean;
  visual?: boolean;
  perf?: boolean;
  /** จุดที่เปลี่ยนทุกวัน ปิดทับก่อนเทียบภาพ */
  mask?: (page: Page) => Locator[];
}

export interface ApiDef {
  key: string;
  title: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  status: number;
  schema?: ZodType;
  /** ชื่อตัวแปร .env ที่เก็บ Bearer token ถ้าใส่ บอทจะเพิ่มเคส "ไม่มี token" ให้เอง */
  tokenEnv?: string;
  /** status เมื่อไม่มี token (ค่าเริ่มต้น 401) */
  noTokenStatus?: number;
  /** เคสข้อมูลผิด */
  invalid?: { key: string; title: string; path?: string; body?: unknown; status: number }[];
}

export interface UserDef {
  /** ชื่อผู้ใช้ที่ไม่เป็นความลับ ถ้าเป็นความลับให้ใช้ usernameEnv */
  username?: string;
  usernameEnv?: string;
  passwordEnv: string;
}
export interface Credentials { username: string; password: string }

export interface SiteInput {
  /** ตัวย่อ A-Z0-9 ใช้ใน ID เช่น SD -> TC-SD-01-01 */
  key: string;
  baseURL: string;
  /** hostname ที่บอทแตะได้ */
  allowlist: string[];
  /** true เฉพาะเว็บของตัวเอง: เปิดชุด @perf @security และ k6 */
  owned: boolean;
  testIdAttribute?: string;
  /** พอร์ตอื่นบน localhost ที่หน้าเว็บเรียก เช่น API (ใช้เมื่อ baseURL เป็น localhost และรันใน Docker) */
  localPorts?: number[];
  users?: Record<string, UserDef>;
  login?: (page: Page, creds: Credentials) => Promise<void>;
  pages: PageDef[];
  api?: ApiDef[];
  /** ไฟล์ static ที่โหลดซ้ำทุกหน้า โหลดจริงครั้งเดียวแล้วใช้ซ้ำข้ามเทสต์ 15 นาที (ยกเว้น @perf) */
  reuseResponses?: RegExp;
  /** เกณฑ์ performance (มิลลิวินาที ยกเว้น cls) */
  perf?: { ttfbMs: number; loadMs: number; lcpMs: number; inpMs: number; cls: number };
  security?: {
    /** ช่องกรอกที่จะลองใส่ค่าที่พยายามรันสคริปต์ */
    inputs?: { key: string; path: string; field: (page: Page) => Locator }[];
    /** path ที่สะท้อนค่าจาก URL ใส่ {payload} ตรงจุดที่จะแทนค่า */
    urls?: { key: string; path: string }[];
    /** หน้าที่ต้องล็อกอิน เปิดตรงๆ แล้วต้องเห็น element นี้แทน (เช่นฟอร์มล็อกอิน) */
    protectedPages?: { key: string; path: string; redirected: (page: Page) => Locator }[];
    headers?: string[];
  };
  links?: { maxPages: number; external: boolean; maxExternal?: number; ignore?: string[] };
  explore?: {
    maxDepth: number; maxPages: number; maxActions: number;
    user?: string;
    /** คำต้องห้ามเพิ่มจากค่าเริ่มต้น */
    forbidden?: string[];
    /** regex ของ error ที่รู้แล้วว่าไม่ใช่บั๊ก */
    ignore?: string[];
  };
  /** test case ที่รู้ว่าพังอยู่แล้ว: ยังขึ้นรายงานและมี bug report แต่ไม่ทำให้คำสั่งจบด้วย error */
  knownIssues?: Record<string, string>;
}

export interface Site extends SiteInput { name: string; dir: string }

export const defineSite = (site: SiteInput) => site;

export const siteNames = () =>
  readdirSync(SITES_DIR).filter(n => existsSync(join(SITES_DIR, n, 'site.config.ts')));

export const siteUrl = (site: SiteInput, path = '') =>
  new URL(path.replace(/^\//, ''), site.baseURL.endsWith('/') ? site.baseURL : `${site.baseURL}/`).href;

export const isAllowed = (site: SiteInput, url: string) => {
  const u = new URL(url);
  return /^https?:$/.test(u.protocol) && site.allowlist.includes(u.hostname);
};

export function assertAllowed(site: SiteInput, url = site.baseURL) {
  if (!isAllowed(site, url)) throw new Error(`หยุด: ${new URL(url).origin} ไม่อยู่ใน allowlist (${site.allowlist.join(', ') || 'ว่าง'})`);
}

/** fresh = อ่านไฟล์ใหม่ถ้าถูกแก้ ใช้กับ UI ที่เปิดค้างไว้นาน (ปกติ Node จำไฟล์ที่ import แล้ว) */
export async function loadSite(name = process.env.BOT_SITE, fresh = false): Promise<Site> {
  if (!name || !/^[\w-]+$/.test(name)) throw new Error(`ต้องระบุเว็บด้วย --site <ชื่อ> ที่มี: ${siteNames().join(', ')}`);
  const dir = join(SITES_DIR, name);
  const file = join(dir, 'site.config.ts');
  if (!existsSync(file)) throw new Error(`ไม่มี sites/${name}/site.config.ts เว็บที่มี: ${siteNames().join(', ')}`);
  const site: Site = { ...(await import(pathToFileURL(file).href + (fresh ? `?v=${statSync(file).mtimeMs}` : ''))).default, name, dir };
  if (!/^[A-Z0-9]+$/.test(site.key)) throw new Error(`key ของ ${name} ต้องเป็น A-Z หรือ 0-9`);
  assertAllowed(site);
  return site;
}

export function credentials(site: SiteInput, user: string): Credentials {
  const def = site.users?.[user];
  if (!def) throw new Error(`ไม่มีผู้ใช้ "${user}" ใน site.config.ts`);
  const username = def.username ?? process.env[def.usernameEnv ?? ''];
  const password = process.env[def.passwordEnv];
  if (!username || !password) throw new Error(`ยังไม่ได้ตั้ง ${[def.usernameEnv, def.passwordEnv].filter(Boolean).join(' / ')} ใน .env`);
  return { username, password };
}

/** ตัวแปร .env ที่เว็บนี้ต้องใช้แต่ยังไม่ได้ตั้ง */
export function missingEnv(site: SiteInput): string[] {
  const names = [
    ...Object.values(site.users ?? {}).flatMap(u => [u.usernameEnv, u.passwordEnv]),
    ...(site.api ?? []).map(a => a.tokenEnv),
  ].filter((n): n is string => !!n);
  return [...new Set(names)].filter(n => !process.env[n]);
}
