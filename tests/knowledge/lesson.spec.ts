import { LessonPage } from '../../sites/knowledge/pages/lesson.page.ts';
import { expect, test } from '../../src/fixtures.ts';

const readStates = [
  { id: 'TC-KH-03-02', name: 'กดครั้งเดียว = อ่านจบแล้ว', clicks: 1, reload: false, read: true },
  { id: 'TC-KH-03-03', name: 'กดซ้ำ = ยังไม่อ่าน', clicks: 2, reload: false, read: false },
  { id: 'TC-KH-03-04', name: 'รีเฟรชแล้วยังอ่านจบแล้ว', clicks: 1, reload: true, read: true },
];
for (const c of readStates) {
  test(`${c.id} Mark as Read: ${c.name}`, { tag: '@e2e' }, async ({ page }) => {
    const lesson = new LessonPage(page);
    await lesson.open();
    await test.step('กด Mark as Read', () => lesson.unread.click());
    if (c.clicks === 2) await test.step('กดซ้ำ', () => lesson.read.click());
    if (c.reload) await test.step('รีเฟรช', () => page.reload());
    await expect(c.read ? lesson.read : lesson.unread).toBeVisible();
  });
}

const scores = [
  { id: 'TC-KH-04-01', correct: 3, message: 'ผ่านแล้ว!' },
  { id: 'TC-KH-04-02', correct: 2, message: 'ผ่านแล้ว!' },
  { id: 'TC-KH-04-03', correct: 1, message: 'เกือบแล้ว' },
  { id: 'TC-KH-04-04', correct: 0, message: 'เกือบแล้ว' },
];
for (const c of scores) {
  test(`${c.id} ควิซตอบถูก ${c.correct} จาก 3`, { tag: '@e2e' }, async ({ page }) => {
    const lesson = new LessonPage(page);
    const content = await lesson.open();
    expect(content.quiz, 'บทตัวอย่างต้องมีควิซ 3 ข้อ').toHaveLength(3);
    await test.step(`ตอบถูก ${c.correct} ข้อ`, () => lesson.answer(content, c.correct));
    await expect(page.getByText(c.message)).toBeVisible();
    await expect(page.getByText(`คะแนนดีที่สุด ${c.correct}/3`)).toBeVisible();
  });
}

test('TC-KH-04-05 ทำใหม่ได้คะแนนต่ำกว่า ยังเก็บคะแนนดีที่สุด', { tag: '@e2e' }, async ({ page }) => {
  const lesson = new LessonPage(page);
  const content = await lesson.open();
  await test.step('รอบแรกตอบถูกหมด', () => lesson.answer(content, 3));
  await test.step('กดทำใหม่ ตอบผิดหมด', async () => {
    await lesson.retry.click();
    await lesson.answer(content, 0);
  });
  await expect(page.getByText('เกือบแล้ว')).toBeVisible();
  await expect(page.getByText('คะแนนดีที่สุด 3/3')).toBeVisible();
});

const flips = [
  { id: 'TC-KH-06-01', name: 'กดหนึ่งครั้งเห็นคำตอบ', clicks: 1, flipped: true },
  { id: 'TC-KH-06-02', name: 'กดสองครั้งกลับเป็นคำถาม', clicks: 2, flipped: false },
  { id: 'TC-KH-06-03', name: 'กด Enter เห็นคำตอบ', clicks: 0, flipped: true },
];
for (const c of flips) {
  test(`${c.id} แฟลชการ์ด: ${c.name}`, { tag: '@e2e' }, async ({ page }) => {
    const lesson = new LessonPage(page);
    await lesson.open();
    if (c.clicks) for (let i = 0; i < c.clicks; i++) await test.step('กดการ์ด', () => lesson.flashcard.click());
    else await test.step('โฟกัสการ์ดแล้วกด Enter', () => lesson.flashcard.press('Enter'));
    // เว็บบอกสถานะด้านของการ์ดด้วย class เท่านั้น ไม่มี aria-pressed
    if (c.flipped) await expect(lesson.flashcard).toContainClass('flipped');
    else await expect(lesson.flashcard).not.toContainClass('flipped');
  });
}
