import type { Page } from '@playwright/test';
import type { Lesson } from '../schema.ts';

/** บทเรียนที่ใช้เทสต์ เลือกบทที่ไม่เปลี่ยนทุกวัน */
export const SAMPLE = { slug: 'tester-course', file: 'data/lessons/07-tester-course.json' };

export class LessonPage {
  constructor(private page: Page) {}
  get title() { return this.page.getByRole('heading', { level: 1 }); }
  get unread() { return this.page.getByRole('button', { name: 'Mark as Read' }); }
  get read() { return this.page.getByRole('button', { name: '✓ อ่านจบแล้ว' }); }
  get flashcard() { return this.page.getByRole('button', { name: /^แฟลชการ์ด / }).first(); }
  get retry() { return this.page.getByRole('button', { name: 'ทำใหม่' }); }

  /** เปิดบทเรียนตัวอย่างและคืนเนื้อหาชุดเดียวกับที่หน้าเว็บใช้ */
  async open(): Promise<Lesson> {
    const [res] = await Promise.all([
      this.page.waitForResponse(r => r.url().endsWith(SAMPLE.file)),
      this.page.goto(`#/lesson/${SAMPLE.slug}`),
    ]);
    const lesson = await res.json() as Lesson;
    await this.title.waitFor();
    return lesson;
  }

  /** ตอบควิซให้ถูกตามจำนวนที่กำหนด ข้อที่เหลือตอบผิด */
  async answer(lesson: Lesson, correct: number) {
    for (const [i, q] of lesson.quiz.entries()) {
      const pick = i < correct ? q.answer : (q.answer + 1) % q.choices.length;
      await this.page.getByRole('button', { name: `${String.fromCharCode(65 + pick)}) ${q.choices[pick]}`, exact: true }).click();
    }
  }
}
