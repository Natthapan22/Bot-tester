import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ROOT, missingEnv, type Site } from './config.ts';
import { newFailures, readResults, reportDir } from './results.ts';
import { OWNED_ONLY, TAGS } from './suites.ts';

export interface RunOptions { tag?: string; project?: string[]; headed?: boolean; updateSnapshots?: boolean; /** เปิดหน้าต่าง Playwright ให้เลือกทีละเทสต์ */ pick?: boolean }

const playwrightCli = createRequire(import.meta.url).resolve('@playwright/test/cli');

/** @returns exit code: 1 เมื่อมีเทสต์พังที่ไม่ได้อยู่ใน knownIssues */
export function run(site: Site, opts: RunOptions = {}): number {
  // ลบก่อนเช็กอะไรทั้งนั้น รอบที่เริ่มไม่ได้จะได้ไม่ถูกสรุปด้วยผลเก่า
  if (!opts.pick) rmSync(join(reportDir(site), 'results.json'), { force: true });
  const tag = `@${(opts.tag ?? '@regression').replace(/^@/, '')}`;
  if (!(TAGS as readonly string[]).includes(tag)) throw new Error(`ไม่รู้จัก tag ${tag} ใช้ได้: ${TAGS.join(' ')}`);
  if (OWNED_ONLY.includes(tag) && !site.owned) throw new Error(`หยุด: ${tag} รันได้เฉพาะเว็บของตัวเอง (owned: true ใน site.config.ts)`);
  const missing = missingEnv(site);
  if (missing.length) throw new Error(`ยังไม่ได้ตั้งค่าใน .env: ${missing.join(', ')} (ดูตัวอย่างใน .env.example)`);

  const args = [playwrightCli, 'test', '--config', join(ROOT, 'playwright.config.ts')];
  if (tag !== '@regression') args.push('--grep', `${tag}(?![\\w-])`);
  if (tag === '@smoke') args.push('--global-timeout', '120000');
  for (const p of opts.project ?? []) args.push('--project', p);
  if (opts.headed) args.push('--headed');
  if (opts.updateSnapshots) args.push('--update-snapshots');

  const spawn = () => spawnSync(process.execPath, args, {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, BOT_SITE: site.name, BOT_TAG: tag },
  }).status;
  if (opts.pick) {
    const { BOT_DOCKER, BOT_PICK_PORT } = process.env;
    if (BOT_DOCKER) { // ใน container ไม่มีหน้าจอ เปิดเป็นหน้าเว็บแทน
      args.push('--ui-host', '0.0.0.0', '--ui-port', BOT_PICK_PORT!);
      console.log(`เปิดหน้าเลือกทีละเทสต์ที่ http://127.0.0.1:${BOT_PICK_PORT}/`);
    } else args.push('--ui');
    return spawn() ?? 1;
  }

  const status = spawn();

  const result = readResults(site);
  if (!result || result.errors.length || !result.tests.length) return status || 1;
  const failed = result.tests.filter(t => t.status === 'failed');
  const fresh = newFailures(site, result);
  if (failed.length > fresh.length) console.log(`\nพังจากปัญหาที่รู้อยู่แล้ว ${failed.length - fresh.length} รายการ (knownIssues ใน site.config.ts)`);
  console.log(`HTML report: npx playwright show-report playwright-report/${site.name}`);
  return fresh.length ? 1 : 0;
}
