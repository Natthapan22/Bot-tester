import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, type Site } from './config.ts';
import { parseCsv } from './csv.ts';
import { suiteCases } from './suites.ts';

export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const isPriority = (v: string | undefined): v is Priority => (PRIORITIES as readonly string[]).includes(v ?? '');

export const CSV_HEADER = ['ID', 'Requirement', 'ชื่อ', 'ขั้นตอน', 'ข้อมูลทดสอบ', 'ผลที่คาดหวัง', 'ประเภท', 'ความสำคัญ', 'เทคนิค', 'ที่มา'];
export interface TestCase {
  id: string; requirement: string; title: string; steps: string; data: string; expected: string;
  kind: string; priority: Priority; technique: string;
  /** auto = design สร้างใหม่ทุกครั้ง, manual = คนเขียนเอง design ไม่แตะ */
  origin: string;
}

export const docsDir = (site: Site) => join(ROOT, 'docs', site.name);
export const casesFile = (site: Site) => join(docsDir(site), 'test-cases.csv');

export function readCases(site: Site): TestCase[] {
  if (!existsSync(casesFile(site))) return [];
  return parseCsv(readFileSync(casesFile(site), 'utf8')).slice(1).filter(r => r[0]).map(r => ({
    id: r[0], requirement: r[1], title: r[2], steps: r[3], data: r[4], expected: r[5], kind: r[6],
    priority: isPriority(r[7]) ? r[7] : 'Medium', technique: r[8] ?? '', origin: r[9] || 'manual',
  }));
}

/** รายละเอียดเคสสำหรับ bug report ใช้ได้แม้ยังไม่เคยรัน design */
export function caseLookup(site: Site) {
  const map = new Map<string, Pick<TestCase, 'steps' | 'expected' | 'priority'>>();
  for (const c of [...suiteCases(site), ...readCases(site)]) map.set(c.id, c);
  return map;
}
