import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { BUGS_DIR } from './bugs.ts';
import { docsDir } from './cases.ts';
import { ROOT, SITES_DIR, loadSite, siteNames, type Site } from './config.ts';

/** เอาเว็บออก: สิ่งที่คนเขียน (config, requirement, เทสต์, เอกสาร) ย้ายไป .removed/ กู้คืนได้ ส่วนผลรันลบทิ้ง */
export async function removeSite(name: string): Promise<string> {
  if (!siteNames().includes(name)) throw new Error('ไม่มีเว็บนี้');
  const key = await loadSite(name, true).then(s => s.key, () => null); // config เสียก็ต้องลบได้

  const bin = join(ROOT, '.removed', `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  mkdirSync(bin, { recursive: true });
  for (const [as, from] of [['tests', join(ROOT, 'tests', name)], ['docs', docsDir({ name } as Site)], ['sites', join(SITES_DIR, name)]]) {
    if (existsSync(from)) renameSync(from, join(bin, as));
  }
  // baseline เก่าต้องไม่ถูกใช้เทียบ ถ้าวันหลังเพิ่มเว็บชื่อเดิมกลับมา
  for (const d of [`reports/${name}`, `playwright-report/${name}`, `test-results/${name}`, `test-results/${name}-explore`, `snapshots/${name}`]) rmSync(join(ROOT, d), { recursive: true, force: true });
  if (key && existsSync(BUGS_DIR)) for (const f of readdirSync(BUGS_DIR)) if (f.startsWith(`BUG-${key}-`)) rmSync(join(BUGS_DIR, f), { recursive: true, force: true });
  return relative(ROOT, bin);
}
