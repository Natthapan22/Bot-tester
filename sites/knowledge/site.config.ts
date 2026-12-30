import { defineSite } from '../../src/config.ts';
import { HubPage } from './pages/hub.page.ts';
import { LessonPage, SAMPLE } from './pages/lesson.page.ts';
import { lessonSchema, manifestSchema } from './schema.ts';

export default defineSite({
  key: 'KH',
  baseURL: 'https://natthapan22.github.io/knowledge/',
  allowlist: ['natthapan22.github.io'],
  owned: true,
  reuseResponses: /\/data\/lessons\//, // หน้าเดียวโหลดราว 200 ไฟล์ ยิงทุกเทสต์แล้ว GitHub Pages ตอบ 429

  pages: [
    { key: 'home', path: '', ready: p => new HubPage(p).cards.first(), smoke: true, a11y: true, perf: true },
    { key: 'category', path: '#/category/testing-qa', ready: p => new HubPage(p).cards.first(), smoke: true },
    {
      key: 'lesson', path: `#/lesson/${SAMPLE.slug}`, ready: p => new LessonPage(p).title, smoke: true, a11y: true, visual: true, perf: true,
      mask: p => [p.getByRole('banner'), new HubPage(p).menu], // streak และจำนวนบทเปลี่ยนทุกวัน
    },
  ],

  api: [
    { key: 'manifest', title: 'manifest ถูกโครงสร้าง id และ slug ไม่ซ้ำ', path: 'data/manifest.json', status: 200, schema: manifestSchema },
    {
      key: 'lesson', title: 'ไฟล์บทเรียนถูกโครงสร้าง', path: SAMPLE.file, status: 200, schema: lessonSchema,
      invalid: [{ key: 'missing', title: 'บทเรียนที่ไม่มีตอบ 404', path: 'data/lessons/bot-tester-not-found.json', status: 404 }],
    },
  ],

  // LCP, INP, CLS ใช้เกณฑ์ "ดี" ของ Core Web Vitals
  perf: { ttfbMs: 800, loadMs: 4000, lcpMs: 2500, inpMs: 200, cls: 0.1 },

  security: {
    inputs: [{ key: 'search', path: '', field: p => new HubPage(p).search }],
    urls: [{ key: 'category', path: '#/category/{payload}' }, { key: 'lesson', path: '#/lesson/{payload}' }],
    headers: ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options'],
  },

  links: { maxPages: 25, external: true, maxExternal: 40 },

  explore: { maxDepth: 2, maxPages: 15, maxActions: 12 },

  knownIssues: {
    'TC-KH-SECURITY-HEADER-X-CONTENT-TYPE-OPTIONS': 'GitHub Pages ตั้ง response header เองไม่ได้',
    'TC-KH-SECURITY-HEADER-X-FRAME-OPTIONS': 'GitHub Pages ตั้ง response header เองไม่ได้',
  },
});
