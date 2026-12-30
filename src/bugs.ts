import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { PRIORITIES, caseLookup, type Priority } from './cases.ts';
import { ROOT, type Site } from './config.ts';
import { redact } from './redact.ts';
import { isKnown, type RunResult, type TestResult } from './results.ts';

export interface Bug {
  id: string;
  title: string;
  severity: Priority;
  source: string;
  caseIds: string[];
  steps: string[];
  expected: string;
  actual: string;
  where: string[];
  url?: string;
  evidence: { name: string; path: string }[];
  known?: string;
}

export const BUGS_DIR = join(ROOT, 'reports', 'bugs');

/** ID เดิมทุกรอบสำหรับปัญหาเดิม ใช้กันสร้าง GitHub Issue ซ้ำ */
export const bugId = (site: Site, fingerprint: string) =>
  `BUG-${site.key}-${createHash('sha256').update(fingerprint).digest('hex').slice(0, 8)}`;

function severity(tests: TestResult[], priority?: Priority): Priority {
  if (priority) return priority;
  const tags = tests.flatMap(t => t.tags);
  return tags.includes('@smoke') ? 'Critical' : tags.includes('@security') ? 'High' : tags.includes('@visual') ? 'Low' : 'Medium';
}

/** เทสต์เดียวที่พังหลายเบราว์เซอร์รวมเป็นบั๊กเดียว */
export function bugsFromRun(site: Site, run: RunResult): Bug[] {
  const cases = caseLookup(site);
  const groups = Map.groupBy(run.tests.filter(t => t.status === 'failed'), t => t.ids.join(' ') || `${t.file} ${t.title}`);
  return [...groups].map(([key, tests]) => {
    const [first] = tests;
    const info = first.ids.map(id => cases.get(id)).find(Boolean);
    return {
      id: bugId(site, key),
      title: first.title,
      severity: severity(tests, info?.priority),
      source: `เทสต์อัตโนมัติ ${first.file}`,
      caseIds: first.ids,
      steps: first.steps.length ? first.steps : info ? info.steps.split(' > ') : ['รันเทสต์ตามไฟล์ด้านบน'],
      expected: info?.expected ?? 'ผ่านตามเงื่อนไขในเทสต์',
      actual: (first.error ?? 'ไม่มีข้อความ error').split(/\n\s*Call log:/)[0].trim(),
      where: tests.map(t => t.project),
      evidence: first.attachments,
      known: isKnown(site, first.ids) ? first.ids.map(id => site.knownIssues?.[id]).find(Boolean) : undefined,
    };
  });
}

export function bugMarkdown(site: Site, bug: Bug, evidence: string[]): string {
  // fence ยาวกว่า ``` ที่อาจอยู่ในข้อความ
  const block = (s: string) => `\`\`\`\`text\n${s.slice(0, 4000)}\n\`\`\`\``;
  const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
  return redact(`# ${bug.id}: ${oneLine(bug.title)}

- **ความรุนแรง:** ${bug.severity}
- **เว็บ:** ${site.name} (${bug.url ?? site.baseURL})
- **เบราว์เซอร์/อุปกรณ์:** ${bug.where.join(', ')}
- **Test case:** ${bug.caseIds.join(', ') || '-'}
- **พบจาก:** ${bug.source}
${bug.known ? `- **ปัญหาที่รู้อยู่แล้ว:** ${bug.known}\n` : ''}
## ขั้นตอนทำซ้ำ
${bug.steps.map((s, i) => `${i + 1}. ${oneLine(s)}`).join('\n')}

## คาดหวัง
${bug.expected}

## ที่เกิดขึ้นจริง
${block(bug.actual)}

## หลักฐาน
${evidence.map(f => (/\.png$/.test(f) ? `![screenshot](${f})` : `- [${basename(f)}](${f})${/trace.*\.zip$/.test(f) ? ` เปิดด้วย \`npx playwright show-trace reports/bugs/${f}\`` : ''}`)).join('\n') || '-'}
`);
}

/** เขียนใหม่ทั้งชุดของเว็บนี้ หลักฐานคัดลอกมาเก็บเพราะ test-results/ ถูกล้างทุกครั้งที่รัน */
export function writeBugs(site: Site, bugs: Bug[]) {
  mkdirSync(BUGS_DIR, { recursive: true });
  for (const f of readdirSync(BUGS_DIR)) if (f.startsWith(`BUG-${site.key}-`)) rmSync(join(BUGS_DIR, f), { recursive: true });
  bugs.sort((a, b) => PRIORITIES.indexOf(a.severity) - PRIORITIES.indexOf(b.severity) || a.id.localeCompare(b.id));
  for (const bug of bugs) {
    const dir = join(BUGS_DIR, bug.id);
    const files = bug.evidence.filter(e => existsSync(e.path) && /\.(png|webm|zip)$/.test(e.path)).map((e, i) => {
      mkdirSync(dir, { recursive: true });
      const to = join(dir, `${i + 1}-${e.name.replace(/[^\w-]/g, '-')}${extname(e.path)}`);
      copyFileSync(e.path, to);
      return relative(BUGS_DIR, to).replaceAll('\\', '/');
    });
    writeFileSync(join(BUGS_DIR, `${bug.id}.md`), bugMarkdown(site, bug, files));
  }
}
