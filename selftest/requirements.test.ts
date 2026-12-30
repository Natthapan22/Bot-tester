import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { CSV_HEADER, casesFile, docsDir, type TestCase } from '../src/cases.ts';
import type { Site } from '../src/config.ts';
import { parseCsv, toCsv } from '../src/csv.ts';
import { buildCases } from '../src/design.ts';
import { parseRequirements, reviewRequirements } from '../src/requirements.ts';

const site: Site = { name: 'fixture', dir: '', key: 'FX', baseURL: 'http://127.0.0.1/', allowlist: ['127.0.0.1'], owned: true, pages: [] };
const req = (body: string, id = 'REQ-FX-01') => `## ${id}: เรื่อง ${id}\n- ความสำคัญ: High\n- ประเภท: functional\n${body}\n`;
const kinds = (text: string) => reviewRequirements(parseRequirements(text)).map(f => f.kind);

test('ช่วงค่าให้ค่าขอบครบ: ต่ำกว่า/เท่ากับ/กลาง/เท่ากับ/เกิน', () => {
  const cases = buildCases(site, parseRequirements(req('- ช่วงค่า: อายุ 18..60 ปี => แจ้งว่าอายุไม่ถูกต้อง')));
  assert.deepEqual(cases.map(c => [c.data, c.kind]), [
    ['อายุ=17', 'Negative'], ['อายุ=18', 'Edge'], ['อายุ=39', 'Positive'], ['อายุ=60', 'Edge'], ['อายุ=61', 'Negative'],
  ]);
});

test('จับ requirement ที่ขัดกัน ขาด และวัดไม่ได้', () => {
  assert.deepEqual(kinds(req('- ตาราง: a=1 => ผ่าน: x\n- ตาราง: a=1 => ปฏิเสธ: y')), ['ขัดกัน']);
  assert.deepEqual(kinds(req('- ตาราง: a=1 & b=1 => x\n- ตาราง: a=2 & b=2 => y')), ['ขาดข้อมูล']);
  assert.deepEqual(kinds(req('- สถานะ: A --กด--> B\n- สถานะ: A --กด--> C\n- สถานะ: B --กด--> A\n- สถานะ: C --กด--> A')), ['ขัดกัน']);
  assert.deepEqual(kinds(req('- ช่วงค่า: อายุ 1..5 ปี => x') + req('- ช่วงค่า: อายุ 1..9 ปี => x', 'REQ-FX-02')), ['ขัดกัน']);
  assert.deepEqual(kinds(req('- เกณฑ์: เปิดหน้า => โหลดเร็ว')), ['ไม่ชัด']);
  assert.deepEqual(kinds(req('')), ['ขาดข้อมูล']);
  assert.deepEqual(kinds(req('- เกณฑ์: กดบันทึก => ขึ้นว่าสำเร็จ')), []);
});

test('แทรกเคสใหม่แล้ว ID เดิมไม่เลื่อน และเคสที่คนเขียนเองไม่หาย', () => {
  const row = (c: TestCase) => [c.id, c.requirement, c.title, c.steps, c.data, c.expected, c.kind, c.priority, c.technique, c.origin];
  try {
    const first = buildCases(site, parseRequirements(req('- เกณฑ์: ก => 1\n- เกณฑ์: ข => 2\n- เกณฑ์: ข => 3')));
    const manual: TestCase = { ...first[0], id: 'TC-FX-01-90', title: 'เขียนเอง, มี "คำพูด"\nสองบรรทัด', origin: 'manual' };
    mkdirSync(docsDir(site), { recursive: true });
    writeFileSync(casesFile(site), toCsv([CSV_HEADER, ...[...first, manual].map(row)]));
    const next = buildCases(site, parseRequirements(req('- เกณฑ์: ใหม่ => 0\n- เกณฑ์: ก => 1\n- เกณฑ์: ข => 2\n- เกณฑ์: ข => 3')));
    assert.equal(new Set(next.map(c => c.id)).size, next.length, 'ID ห้ามซ้ำ');
    const id = (t: string) => next.find(c => c.title === t)?.id;
    assert.deepEqual([id('ก'), id('ข'), id(manual.title)], ['TC-FX-01-01', 'TC-FX-01-02', 'TC-FX-01-90']);
    assert.equal(id('ใหม่'), 'TC-FX-01-91');
  } finally { rmSync(docsDir(site), { recursive: true, force: true }); }
});

test('CSV กันสูตรของ Excel และอ่านกลับได้ค่าเดิม', () => {
  const rows = [['=1+1', '-', 'a,b', '"x"\ny']];
  assert.ok(toCsv(rows).includes("'=1+1,-,"));
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
});
