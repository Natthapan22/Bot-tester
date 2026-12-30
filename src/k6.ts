import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT, assertAllowed, siteUrl, type Site } from './config.ts';

export function k6(site: Site): number {
  if (!site.owned) throw new Error('หยุด: k6 รันได้เฉพาะเว็บของตัวเอง (owned: true ใน site.config.ts)');
  // เฉพาะหน้าที่ไม่ต้องล็อกอิน ตัด #hash ออกเพราะเซิร์ฟเวอร์เห็นเป็นหน้าเดียวกัน
  const targets = [...new Set(site.pages.filter(p => p.perf && !p.user).map(p => siteUrl(site, p.path).replace(/#.*/, '')))];
  if (!targets.length) throw new Error('ไม่มีหน้าที่ตั้ง perf: true ใน site.config.ts');
  targets.forEach(t => assertAllowed(site, t));

  const vars = { TARGETS: JSON.stringify(targets), P95_MS: String(site.perf?.ttfbMs ?? 800) };
  const flags = Object.entries(vars).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  const local = spawnSync('k6', ['run', ...flags, join(ROOT, 'perf/light.k6.js')], { stdio: 'inherit' });
  if (!local.error) return local.status ?? 1;
  console.log('ไม่พบ k6 ในเครื่อง ใช้ Docker แทน');
  const docker = spawnSync('docker', ['run', '--rm', '-v', `${join(ROOT, 'perf')}:/perf:ro`, 'grafana/k6', 'run', ...flags, '/perf/light.k6.js'], { stdio: 'inherit' });
  if (docker.error) throw new Error('ต้องติดตั้ง k6 (https://grafana.com/docs/k6/latest/set-up/install-k6/) หรือ Docker');
  return docker.status ?? 1;
}
