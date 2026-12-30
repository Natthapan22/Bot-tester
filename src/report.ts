import { appendFileSync } from 'node:fs';
import { bugsFromRun, writeBugs } from './bugs.ts';
import type { Site } from './config.ts';
import { bugsFromExplore, readExplore } from './explore.ts';
import { createIssues } from './issues.ts';
import { notify } from './notify.ts';
import { traceability } from './plan.ts';
import { redact } from './redact.ts';
import { readResults } from './results.ts';
import { writeSummary } from './summary.ts';

export async function report(site: Site, opts: { githubIssues?: boolean } = {}): Promise<number> {
  const run = readResults(site);
  if (!run) throw new Error(`ยังไม่มีผลเทสต์ รัน npx bot-tester run --site ${site.name} ก่อน`);
  const explored = readExplore(site);
  const bugs = [...bugsFromRun(site, run), ...(explored ? bugsFromExplore(site, explored) : [])];
  writeBugs(site, bugs);
  const s = writeSummary(site, run, bugs, explored, traceability(site).rows);

  const fresh = bugs.filter(b => !b.known);
  const text = redact([
    `${fresh.length ? '❌' : '✅'} ${site.name} ${run.tag}: ผ่าน ${s.percent}%`,
    `ผ่าน ${s.counts.passed} พัง ${s.counts.failed} ไม่นิ่ง ${s.counts.flaky} ข้าม ${s.counts.skipped}${s.previous ? ` (เพิ่งพัง ${s.broke.length} หายแล้ว ${s.fixed.length})` : ''}`,
    `requirement ที่มีเทสต์ ${s.covered}/${s.requirements}`,
    `บั๊กใหม่ ${fresh.length} รู้อยู่แล้ว ${bugs.length - fresh.length}`,
    ...fresh.slice(0, 10).map(b => `- [${b.severity}] ${b.id} ${b.title}`),
  ].join('\n'));
  console.log(`\n${text}\n\nสรุป HTML: ${s.file}\nbug report: reports/bugs/ (${bugs.length} ไฟล์)`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${text.replace('\n', '\n\n')}\n\n`);

  if (opts.githubIssues || process.env.GITHUB_ISSUES === 'true') await createIssues(bugs);
  const sent = await notify(text);
  if (sent.length) console.log(`ส่งสรุปเข้า ${sent.join(', ')} แล้ว`);
  return 0;
}
