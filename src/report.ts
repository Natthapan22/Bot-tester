import { bugsFromRun, writeBugs } from './bugs.ts';
import type { Site } from './config.ts';
import { readResults } from './results.ts';

export function report(site: Site): number {
  const run = readResults(site);
  if (!run) throw new Error(`ยังไม่มีผลเทสต์ รัน npx bot-tester run --site ${site.name} ก่อน`);
  const bugs = bugsFromRun(site, run);
  writeBugs(site, bugs);
  console.log(`bug report ${bugs.length} ไฟล์ ใน reports/bugs/`);
  for (const b of bugs) console.log(`  [${b.severity}] ${b.id} ${b.title}${b.known ? ' (รู้อยู่แล้ว)' : ''}`);
  return 0;
}
