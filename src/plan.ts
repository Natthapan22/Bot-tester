import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { docsDir, type TestCase } from './cases.ts';
import { ROOT, type Site } from './config.ts';
import { automatedIds, buildCases } from './design.ts';
import { loadRequirements, reviewRequirements, type Requirement } from './requirements.ts';
import { OWNED_ONLY } from './suites.ts';

export interface Trace { req: Requirement; cases: TestCase[]; automated: string[]; missing: string[]; status: string }

export function traceability(site: Site) {
  const doc = loadRequirements(site);
  const cases = buildCases(site, doc);
  const { ids, fromSpecs } = automatedIds(site);
  const rows = doc.requirements.map((req): Trace => {
    const mine = cases.filter(c => c.requirement === req.id);
    const automated = mine.filter(c => ids.has(c.id)).map(c => c.id);
    const missing = mine.filter(c => !ids.has(c.id)).map(c => c.id);
    const blocked = !site.owned && req.types.length > 0 && req.types.every(t => OWNED_ONLY.includes(`@${t}`));
    const status = blocked ? 'ไม่เทสต์ (ไม่ใช่เว็บของเรา)' : !mine.length ? 'ยังไม่มี test case' : !automated.length ? 'มีเคส ยังไม่มีเทสต์อัตโนมัติ' : missing.length ? 'บางส่วน' : 'ครบ';
    return { req, cases: mine, automated, missing, status };
  });
  const known = new Set(cases.map(c => c.id));
  return { doc, cases, rows, orphans: fromSpecs.filter(id => !known.has(id)) };
}

const cell = (s: string) => s.replace(/\|/g, '\\|');
const list = (items: string[], none = '- ไม่มี') => (items.length ? items.map(i => `- ${i}`).join('\n') : none);

export function plan(site: Site): number {
  const { doc, cases, rows, orphans } = traceability(site);
  const findings = reviewRequirements(doc);
  const gaps = rows.filter(r => ['ยังไม่มี test case', 'มีเคส ยังไม่มีเทสต์อัตโนมัติ', 'บางส่วน'].includes(r.status));
  const suites = [...new Set(cases.flatMap(c => /^ชุด (@\w+)$/.exec(c.technique)?.[1] ?? []))];

  const risks = [
    ...gaps.filter(r => r.req.priority === 'Critical' || r.req.priority === 'High').map(r => `${r.req.id} (${r.req.priority}) ยังมีเทสต์อัตโนมัติไม่ครบ: ${r.missing.join(', ') || 'ไม่มี test case'}`),
    ...(findings.some(f => f.kind === 'ขัดกัน') ? ['requirement บางข้อขัดกัน ผลเทสต์อาจผิดจนกว่าจะได้คำตอบ'] : []),
    ...Object.entries(site.knownIssues ?? {}).map(([id, why]) => `ปัญหาที่รู้อยู่แล้ว ${id}: ${why}`),
    ...(site.owned ? [] : ['ไม่ใช่เว็บของเรา หน้าเว็บอาจเปลี่ยนโดยไม่แจ้ง และไม่ได้วัด performance/security']),
    'เทสต์ผ่านอินเทอร์เน็ตจริง ผลด้านเวลาอาจแกว่งตามเครือข่าย',
  ];

  const md = `# Test Plan: ${site.name}

> สร้างโดย \`npx bot-tester plan --site ${site.name}\` จาก \`${relative(ROOT, join(site.dir, 'requirements.md'))}\` ห้ามแก้ไฟล์นี้ตรงๆ เพราะจะถูกเขียนทับ

- เว็บ: ${site.baseURL}
- requirement ${doc.requirements.length} ข้อ, test case ${cases.length} เคส, มีเทสต์อัตโนมัติ ${rows.reduce((n, r) => n + r.automated.length, 0)} เคส

## 1. ขอบเขต

### เทสต์
${list(doc.inScope)}

### ไม่เทสต์
${list([...doc.outOfScope, ...(site.owned ? [] : ['`@perf` `@security` และ k6: ปิดไว้เพราะ `owned: false`'])])}

## 2. วิธีเทสต์
- ฟังก์ชัน: \`@smoke\` \`@e2e\` บน Chrome, Firefox, WebKit, iPhone 13, Pixel 7
- ชุดกลางจาก \`site.config.ts\`: ${suites.map(s => `\`${s}\``).join(' ') || 'ไม่มี'}
- ออกแบบเคสด้วย Equivalence Partitioning, Boundary Value, Decision Table, State Transition
- ข้อมูลทดสอบเป็นข้อมูลปลอมทั้งหมด

## 3. ความเสี่ยง
${list(risks)}

## 4. เกณฑ์เริ่มเทสต์
- เว็บเปิดได้ และ hostname อยู่ใน allowlist
- ตั้งค่า \`.env\` ครบ
- คำถามระดับ "ขัดกัน" ในหัวข้อ 7 ได้คำตอบแล้ว
- \`@smoke\` ผ่านก่อนเริ่มชุดอื่น

## 5. เกณฑ์ผ่าน
- \`@smoke\` ผ่าน 100% ภายใน 2 นาที
- ไม่มีบั๊กใหม่ระดับ Critical หรือ High (ไม่นับที่อยู่ใน \`knownIssues\`)
- requirement ระดับ Critical มีเทสต์อัตโนมัติครบ
- เทสต์ที่พังทุกตัวมี bug report

## 6. Requirement Traceability Matrix

| Requirement | ชื่อ | ความสำคัญ | Test case | มีเทสต์อัตโนมัติ | สถานะ |
| --- | --- | --- | ---: | ---: | --- |
${rows.map(r => `| ${r.req.id} | ${cell(r.req.title)} | ${r.req.priority ?? '-'} | ${r.cases.length} | ${r.automated.length} | ${r.status} |`).join('\n')}

### เคสที่ยังไม่มีเทสต์อัตโนมัติ
${list(rows.flatMap(r => r.cases.filter(c => r.missing.includes(c.id)).map(c => `${c.id} ${c.title}`)))}
${orphans.length ? `\n### เทสต์ที่อ้าง ID ซึ่งไม่มีใน test case\n${list(orphans)}\n` : ''}
## 7. คำถามถึงเจ้าของ requirement

ตรวจด้วยกฎตายตัว (คำที่วัดไม่ได้, กรณีที่ไม่ได้ระบุผล, ค่าที่ขัดกัน) ความหมายที่ขัดกันแบบภาษาคนยังต้องให้คนอ่าน

${findings.length ? `| Requirement | ลักษณะ | คำถาม |\n| --- | --- | --- |\n${findings.map(f => `| ${f.req} | ${f.kind} | ${cell(f.text)} |`).join('\n')}` : '- ไม่พบ'}
`;
  mkdirSync(docsDir(site), { recursive: true });
  const file = join(docsDir(site), 'test-plan.md');
  writeFileSync(file, md);
  console.log(`test plan: ${relative(ROOT, file)}`);
  console.log(`  requirement ${rows.length} ข้อ: ครบ ${rows.filter(r => r.status === 'ครบ').length}, ยังไม่ครบ ${gaps.length}, คำถาม ${findings.length}`);
  if (orphans.length) console.warn(`  เตือน: เทสต์อ้าง ID ที่ไม่มีใน test case: ${orphans.join(', ')}`);
  return 0;
}
