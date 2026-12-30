import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CSV_HEADER, casesFile, docsDir, readCases, type TestCase } from './cases.ts';
import { ROOT, type Site } from './config.ts';
import { toCsv } from './csv.ts';
import { fakeField, seeded } from './data.ts';
import { loadRequirements, type Requirement, type RequirementDoc } from './requirements.ts';
import { caseIds } from './results.ts';
import { suiteCases } from './suites.ts';

type Draft = Pick<TestCase, 'title' | 'steps' | 'data' | 'expected' | 'kind' | 'technique'>;
const EP = 'Equivalence Partitioning', BV = 'Boundary Value', DT = 'Decision Table', ST = 'State Transition';

function draftsFor(req: Requirement): Draft[] {
  return req.rules.flatMap((r): Draft[] => {
    if (r.type === 'accept' || r.type === 'negative') {
      return [{ title: r.when, steps: r.when, data: '', expected: r.then, kind: r.type === 'accept' ? 'Positive' : 'Negative', technique: EP }];
    }
    if (r.type === 'table') {
      const when = Object.entries(r.when).map(([k, v]) => `${k}=${v}`).join(', ');
      return [{ title: when, steps: `ตั้งค่า ${when} > ส่งข้อมูล`, data: when, expected: r.then, kind: /^(ปฏิเสธ|reject)/i.test(r.then) ? 'Negative' : 'Positive', technique: DT }];
    }
    if (r.type === 'state') {
      return [{ title: `${r.from} > ${r.event} > ${r.to}`, steps: `เริ่มจากสถานะ "${r.from}" > ${r.event}`, data: '', expected: `สถานะเป็น "${r.to}"`, kind: 'Positive', technique: ST }];
    }
    const { min, max, field, unit } = r;
    const isLength = /ตัวอักษร|ตัว|หลัก|char|digit/i.test(unit);
    const nominal = min !== undefined && max !== undefined ? Math.floor((min + max) / 2) : min !== undefined ? min + 10 : Math.floor(max! / 2);
    const points: [number, string, string][] = [];
    if (min !== undefined && min > 0) points.push([min - 1, 'Negative', BV]);
    if (min !== undefined) points.push([min, 'Edge', BV]);
    points.push([nominal, 'Positive', EP]);
    if (max !== undefined) points.push([max, 'Edge', BV], [max + 1, 'Negative', BV]);
    const seen = new Set<number>();
    return points.filter(([n]) => !seen.has(n) && seen.add(n)).map(([n, kind, technique]) => {
      const value = isLength ? (n === 0 ? '(ว่าง)' : seeded(`${req.id}${field}${n}`).string.alpha(Math.min(n, 200)) + (n > 200 ? `... (รวม ${n} ตัว)` : '')) : String(n);
      return { title: `${field} = ${n} ${unit}`.trim(), steps: `กรอก "${field}" ${isLength ? `ยาว ${n} ${unit}` : `ค่า ${n} ${unit}`.trim()} > ส่งข้อมูล`, data: `${field}=${value}`, expected: kind === 'Negative' ? r.then : 'ระบบรับค่า', kind, technique };
    });
  });
}

/** ID เดิมคงอยู่ตราบใดที่ requirement และชื่อเคสไม่เปลี่ยน แทรกบรรทัดใหม่จึงไม่ทำให้เลขเดิมเลื่อน */
export function buildCases(site: Site, doc: RequirementDoc): TestCase[] {
  const old = readCases(site);
  const out: TestCase[] = [];
  for (const req of doc.requirements) {
    const prefix = `TC-${req.id.replace(/^REQ-/, '')}-`;
    const mine = old.filter(c => c.id.startsWith(prefix));
    let last = Math.max(0, ...mine.map(c => Number(c.id.slice(prefix.length)) || 0));
    const used = new Set<string>(); // เคสชื่อซ้ำในข้อเดียวกันต้องได้คนละ ID
    for (const d of draftsFor(req)) {
      const id = mine.find(c => c.origin === 'auto' && c.title === d.title && !used.has(c.id))?.id ?? `${prefix}${String(++last).padStart(2, '0')}`;
      used.add(id);
      const fake = req.fields.map(f => `${f}=${fakeField(f, id)}`).join(', ');
      out.push({ ...d, id, requirement: req.id, data: [d.data, fake].filter(Boolean).join(' ; ') || '-', priority: req.priority ?? 'Medium', origin: 'auto' });
    }
  }
  for (const c of suiteCases(site)) {
    const req = doc.requirements.find(r => r.types.includes(c.suite));
    out.push({ id: c.id, requirement: req?.id ?? '-', title: c.title, steps: c.steps, data: c.data, expected: c.expected, kind: c.kind, priority: c.priority, technique: `ชุด @${c.suite}`, origin: 'auto' });
  }
  const ids = new Set(out.map(c => c.id));
  return [...out, ...old.filter(c => c.origin !== 'auto' && !ids.has(c.id))];
}

/** ID ที่ถูกอ้างใน tests/<เว็บ>/ รวมกับชุดกลางที่สร้างจาก config */
export function automatedIds(site: Site): { ids: Set<string>; fromSpecs: string[] } {
  const dir = join(ROOT, 'tests', site.name);
  const fromSpecs = existsSync(dir)
    ? readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.spec.ts')).flatMap(f => caseIds(readFileSync(join(dir, f), 'utf8')))
    : [];
  return { ids: new Set([...fromSpecs, ...suiteCases(site).map(c => c.id)]), fromSpecs: [...new Set(fromSpecs)] };
}

export function design(site: Site): number {
  const cases = buildCases(site, loadRequirements(site));
  mkdirSync(docsDir(site), { recursive: true });
  writeFileSync(casesFile(site), toCsv([CSV_HEADER, ...cases.map(c => [c.id, c.requirement, c.title, c.steps, c.data, c.expected, c.kind, c.priority, c.technique, c.origin])]));
  console.log(`${cases.length} test case: ${relative(ROOT, casesFile(site))}`);
  for (const [t, list] of Map.groupBy(cases, c => c.technique || 'เขียนเอง')) console.log(`  ${t}: ${list.length}`);
  return 0;
}
