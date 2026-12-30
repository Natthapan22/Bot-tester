import { HubPage } from '../../sites/knowledge/pages/hub.page.ts';
import { LessonPage } from '../../sites/knowledge/pages/lesson.page.ts';
import { expect, test } from '../../src/fixtures.ts';

test('TC-KH-01-01 จำนวนบทเรียนเท่ากับใน manifest', { tag: ['@smoke', '@e2e'] }, async ({ page }) => {
  const hub = new HubPage(page);
  const { lessons } = await hub.open();
  await expect(hub.cards).toHaveCount(lessons.length);
  await expect(hub.count).toHaveText(`${lessons.length} บท`);
});

test('TC-KH-01-02 ไฟล์บทเรียนทุกไฟล์โหลดสำเร็จ', { tag: '@e2e' }, async ({ page }) => {
  const loaded = new Set<string>();
  const broken: string[] = [];
  page.on('response', r => {
    if (/\/data\/lessons\//.test(r.url())) (r.ok() ? loaded.add(r.url()) : broken.push(`${r.status()} ${r.url()}`));
  });
  const { lessons } = await new HubPage(page).open();
  expect(broken).toEqual([]);
  expect(loaded.size).toBe(lessons.length);
});

test('TC-KH-02-01 ค้นหาด้วยชื่อบทเรียน', { tag: '@e2e' }, async ({ page }) => {
  const hub = new HubPage(page);
  const { lessons } = await hub.open();
  const { title } = lessons[0];
  await test.step(`ค้นหา "${title}"`, () => hub.search.fill(title));
  await expect(hub.card(title)).toHaveCount(1);
});

test('TC-KH-02-02 ค้นหาคำที่ไม่มี', { tag: '@e2e' }, async ({ page }) => {
  const hub = new HubPage(page);
  await hub.open();
  await test.step('ค้นหา "zzqqxx-ไม่มีจริง"', () => hub.search.fill('zzqqxx-ไม่มีจริง'));
  await expect(page.getByText('ไม่พบ "zzqqxx-ไม่มีจริง"')).toBeVisible();
  await expect(hub.cards).toHaveCount(0);
});

test('TC-KH-02-03 กรองหมวดบนหน้าแรก', { tag: '@e2e' }, async ({ page }) => {
  const hub = new HubPage(page);
  const { lessons } = await hub.open();
  const { category } = lessons[0];
  await test.step(`กดหมวด ${category}`, () => hub.filter(category).click());
  await expect(hub.cards).toHaveCount(lessons.filter(l => l.category === category).length);
});

test('TC-KH-02-04 เปิดหมวดจากเมนู', { tag: '@e2e' }, async ({ page }) => {
  const hub = new HubPage(page);
  const { lessons } = await hub.open();
  const total = lessons.filter(l => l.category === 'Security').length;
  await test.step('เมนู > Security', () => hub.menu.getByRole('link', { name: 'Security' }).click());
  await expect(page.getByRole('heading', { level: 1, name: 'Security' })).toBeVisible();
  await expect(hub.cards).toHaveCount(total);
});

test('TC-KH-02-05 เปิดหมวดที่ไม่มี', { tag: '@e2e' }, async ({ page }) => {
  await page.goto('#/category/bot-tester-not-found');
  await expect(page.getByText('ไม่พบหมวดหมู่นี้')).toBeVisible();
});

test('TC-KH-03-01 เปิดบทเรียนจากการ์ด', { tag: ['@smoke', '@e2e'] }, async ({ page }) => {
  const hub = new HubPage(page);
  const { lessons } = await hub.open();
  const { title } = lessons[0];
  await test.step(`กดการ์ด "${title}"`, () => hub.card(title).click());
  await expect(new LessonPage(page).title).toHaveText(title);
});

const themes = [
  { id: 'TC-KH-05-01', name: 'มืดไปสว่าง', clicks: 1, reload: false, expected: 'light' },
  { id: 'TC-KH-05-02', name: 'สว่างกลับไปมืด', clicks: 2, reload: false, expected: 'dark' },
  { id: 'TC-KH-05-03', name: 'รีเฟรชแล้วยังสว่าง', clicks: 1, reload: true, expected: 'light' },
];
for (const c of themes) {
  test(`${c.id} ธีม: ${c.name}`, { tag: '@e2e' }, async ({ page }) => {
    const hub = new HubPage(page);
    await hub.open();
    expect(await hub.theme(), 'ธีมเริ่มต้น').toBe('dark');
    for (let i = 0; i < c.clicks; i++) await test.step('กดสลับธีม', () => hub.themeButton.click());
    if (c.reload) await test.step('รีเฟรช', () => hub.open());
    expect(await hub.theme()).toBe(c.expected);
  });
}
