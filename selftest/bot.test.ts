import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { server, PORT, TOKEN } from './server.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, BOT_SITES_DIR: 'selftest/sites', FIXTURE_TOKEN: TOKEN };
const bot = (...args: string[]) => new Promise<{ code: number; out: string }>(done =>
  execFile(process.execPath, ['bin/bot-tester.mjs', ...args, '--site', 'fixture'], { cwd: root, env, maxBuffer: 1 << 26 },
    (e, stdout, stderr) => done({ code: e ? Number(e.code) : 0, out: stdout + stderr })));
const statuses = () => {
  const map: Record<string, string> = {};
  const walk = (s: any) => { for (const x of s.specs) map[x.title.split(' ')[0]] = x.tests[0].status; s.suites?.forEach(walk); };
  JSON.parse(readFileSync(`${root}/reports/fixture/results.json`, 'utf8')).suites.forEach(walk);
  return map;
};

before(() => new Promise<void>(r => server.listen(PORT, '127.0.0.1', r)));
after(() => { server.close(); });

test('@api จับ API ที่ไม่ตรวจ token และโครงสร้างผิด', async () => {
  const { code, out } = await bot('run', '--tag', '@api');
  assert.equal(code, 1, out);
  assert.deepEqual(statuses(), {
    'TC-FX-API-ITEMS': 'expected', 'TC-FX-API-ITEMS-NO-TOKEN': 'expected', 'TC-FX-API-ITEMS-PAGE': 'expected',
    'TC-FX-API-LEAKY': 'unexpected', 'TC-FX-API-LEAKY-NO-TOKEN': 'unexpected',
  });
});

test('report เขียน bug report ครบหัวข้อและไม่เผย token', async () => {
  const { code, out } = await bot('report');
  assert.equal(code, 0, out);
  const files = readdirSync(`${root}/reports/bugs`).filter(f => /^BUG-FX-.*\.md$/.test(f));
  assert.equal(files.length, 2);
  const text = files.map(f => readFileSync(`${root}/reports/bugs/${f}`, 'utf8')).join('\n');
  for (const h of ['ความรุนแรง:** Critical', 'ขั้นตอนทำซ้ำ', 'คาดหวัง', 'ที่เกิดขึ้นจริง', 'chromium']) assert.ok(text.includes(h), h);
  assert.ok(!text.includes(TOKEN));
});
