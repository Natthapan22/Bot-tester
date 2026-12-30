import type { ApiDef, PageDef, SiteInput } from './config.ts';

export const TAGS = ['@smoke', '@e2e', '@regression', '@api', '@visual', '@a11y', '@perf', '@security', '@links'] as const;
export type Suite = 'smoke' | 'api' | 'visual' | 'a11y' | 'perf' | 'security' | 'links';
/** ชุดที่รันได้เฉพาะเว็บของตัวเอง */
export const OWNED_ONLY = ['@perf', '@security'];

export interface SuiteCase {
  id: string;
  suite: Suite;
  title: string;
  steps: string;
  data: string;
  expected: string;
  kind: 'Positive' | 'Negative';
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  page?: PageDef;
  api?: ApiDef;
  /** รายละเอียดเฉพาะชุด เช่น ชื่อ header, ลำดับเคสข้อมูลผิด */
  variant?: string;
}

export const XSS_PAYLOADS = [
  '<script>window.__xss=1</script>',
  '"><img src=x onerror="window.__xss=1">',
  "'><svg onload=window.__xss=1>",
];

/**
 * เคสที่เกิดจาก site.config.ts โดยตรง ทั้ง tests/common และ design ใช้รายการนี้ร่วมกัน
 * ID ในเทสต์กับใน test-cases.csv จึงตรงกันเสมอ
 */
export function suiteCases(site: SiteInput, only?: Suite): SuiteCase[] {
  const out: SuiteCase[] = [];
  const add = (suite: Suite, key: string, c: Omit<SuiteCase, 'id' | 'suite' | 'data' | 'kind'> & Partial<Pick<SuiteCase, 'data' | 'kind'>>) =>
    out.push({ data: '-', kind: 'Positive', ...c, suite, id: `TC-${site.key}-${suite}-${key}`.toUpperCase().replace(/[^A-Z0-9-]/g, '-') });

  for (const page of site.pages) {
    const at = `หน้า ${page.key}`;
    const steps = `${page.user ? `ล็อกอินด้วย ${page.user} > ` : ''}เปิด ${page.path || '/'}`;
    if (page.smoke) add('smoke', page.key, { page, title: `${at} โหลดได้`, steps, expected: 'หน้าแสดงครบ ไม่ขาว ไม่มี error จากสคริปต์', priority: 'Critical' });
    if (page.a11y) add('a11y', page.key, { page, title: `${at} ผ่านเกณฑ์การเข้าถึง`, steps: `${steps} > สแกนด้วย axe (WCAG 2 A/AA)`, expected: 'ไม่มีปัญหาระดับ serious หรือ critical', priority: 'Medium' });
    if (page.visual) add('visual', page.key, { page, title: `${at} หน้าตาไม่เปลี่ยนจากรอบก่อน`, steps: `${steps} > แคปภาพเทียบ baseline`, expected: 'ต่างจาก baseline ไม่เกิน 1%', priority: 'Low' });
    if (page.perf && site.owned && site.perf) {
      const p = site.perf;
      add('perf', page.key, { page, title: `${at} เร็วตามเกณฑ์`, steps: `${steps} 3 ครั้ง ใช้ค่ากลาง`, expected: `TTFB<=${p.ttfbMs}ms, load<=${p.loadMs}ms, LCP<=${p.lcpMs}ms, INP<=${p.inpMs}ms, CLS<=${p.cls}`, priority: 'Medium' });
    }
  }

  for (const api of site.api ?? []) {
    const call = `${api.method ?? 'GET'} ${api.path || '/'}`;
    add('api', api.key, { api, title: api.title, steps: call, data: api.body ? JSON.stringify(api.body) : '-', expected: `status ${api.status}${api.schema ? ' และโครงสร้าง JSON ถูกต้อง' : ''}`, kind: api.status < 400 ? 'Positive' : 'Negative', priority: 'High' });
    if (api.tokenEnv) add('api', `${api.key}-no-token`, { api, variant: 'no-token', title: `${api.title}: ไม่มี token`, steps: `${call} โดยไม่ส่ง Authorization`, expected: `status ${api.noTokenStatus ?? 401}`, kind: 'Negative', priority: 'Critical' });
    api.invalid?.forEach((bad, i) => add('api', `${api.key}-${bad.key}`, { api, variant: String(i), title: `${api.title}: ${bad.title}`, steps: `${api.method ?? 'GET'} ${bad.path ?? api.path}`, data: bad.body ? JSON.stringify(bad.body) : '-', expected: `status ${bad.status}`, kind: 'Negative', priority: 'High' }));
  }

  if (site.owned && site.security) {
    const s = site.security;
    const payloads = `${XSS_PAYLOADS.length} payload`;
    for (const i of s.inputs ?? []) add('security', `xss-${i.key}`, { variant: `input:${i.key}`, title: `ช่อง ${i.key} ไม่รันสคริปต์ที่กรอก`, steps: `เปิด ${i.path || '/'} > กรอก payload`, data: payloads, expected: 'แสดงเป็นข้อความ ไม่รันสคริปต์', kind: 'Negative', priority: 'Critical' });
    for (const u of s.urls ?? []) add('security', `xss-url-${u.key}`, { variant: `url:${u.key}`, title: `ค่าใน URL ${u.key} ไม่รันสคริปต์`, steps: `เปิด ${u.path}`, data: payloads, expected: 'ไม่รันสคริปต์', kind: 'Negative', priority: 'Critical' });
    for (const p of s.protectedPages ?? []) add('security', `auth-${p.key}`, { variant: `auth:${p.key}`, title: `หน้า ${p.key} ต้องล็อกอินก่อน`, steps: `เปิด ${p.path} โดยไม่ล็อกอิน`, expected: 'ถูกพากลับหน้าล็อกอิน', kind: 'Negative', priority: 'Critical' });
    for (const h of s.headers ?? []) add('security', `header-${h}`, { variant: `header:${h}`, title: `มี security header ${h}`, steps: 'เปิดหน้าแรก > ดู response header', expected: `มี ${h}`, priority: 'Medium' });
    add('security', 'cookies', { variant: 'cookies', title: 'cookie ตั้ง HttpOnly และ Secure', steps: `${site.login ? 'ล็อกอิน' : 'เปิดหน้าแรก'} > ดู cookie ของเว็บ`, expected: 'cookie ทุกตัวของเว็บมี HttpOnly และ Secure', priority: 'High' });
  }

  if (site.links) add('links', 'all', { title: 'ลิงก์และรูปไม่เสีย', steps: `ไล่หน้าในเว็บไม่เกิน ${site.links.maxPages} หน้า > เช็กทุกลิงก์และรูป`, expected: 'ไม่มีลิงก์หรือรูปเสีย', priority: 'Medium' });

  return only ? out.filter(c => c.suite === only) : out;
}
