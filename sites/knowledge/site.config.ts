import { defineSite } from '../../src/config.ts';
import { HubPage } from './pages/hub.page.ts';
import { LessonPage, SAMPLE } from './pages/lesson.page.ts';
import { lessonSchema, manifestSchema } from './schema.ts';

export default defineSite({
  key: 'KH',
  baseURL: 'https://natthapan22.github.io/knowledge/',
  allowlist: ['natthapan22.github.io'],
  owned: true,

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
});
