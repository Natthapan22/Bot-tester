import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PASSWORD, PORT, TOKEN, look, server } from './server.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, BOT_SITES_DIR: 'selftest/sites', FIXTURE_TOKEN: TOKEN, FIXTURE_PASSWORD: PASSWORD };
const bot = (...args: string[]) => new Promise<{ code: number; out: string }>(done =>
  execFile(process.execPath, ['bin/bot-tester.mjs', ...args, '--site', 'fixture'], { cwd: root, env, maxBuffer: 1 << 26 },
    (e, stdout, stderr) => done({ code: e ? Number(e.code) : 0, out: stdout + stderr })));

/** รันชุดเดียวบน chromium แล้วคืนสถานะของแต่ละ test case */
async function run(tag: string) {
  const { out } = await bot('run', '--tag', tag, '--project', 'chromium');
  const map: Record<string, string> = {};
  const walk = (s: any) => { for (const x of s.specs) map[x.title.split(' ')[0].replace(/^TC-FX-/, '')] = x.tests[0].status; s.suites?.forEach(walk); };
  try { JSON.parse(readFileSync(`${root}/reports/fixture/results.json`, 'utf8')).suites.forEach(walk); } catch { assert.fail(out); }
  return map;
}
const OK = 'expected', BAD = 'unexpected';

before(() => new Promise<void>(r => server.listen(PORT, '127.0.0.1', r)));
after(() => { server.close(); server.closeAllConnections(); });

test('@smoke ผ่านรวมหน้าที่ต้องล็อกอิน', async () => {
  assert.deepEqual(await run('@smoke'), { 'SMOKE-HOME': OK, 'SMOKE-PRIVATE': OK });
});

test('@a11y จับ input ไม่มี label', async () => {
  assert.deepEqual(await run('@a11y'), { 'A11Y-HOME': OK, 'A11Y-NO-LABEL': BAD });
});

test('@perf จับหน้าที่ช้า', async () => {
  assert.deepEqual(await run('@perf'), { 'PERF-HOME': OK, 'PERF-SLOW': BAD });
});

test('@security จับ XSS, หน้าไม่ล็อก, header ขาด, cookie ไม่ปลอดภัย', async () => {
  assert.deepEqual(await run('@security'), {
    'SECURITY-XSS-SEARCH': BAD, 'SECURITY-XSS-SAFE-SEARCH': OK,
    'SECURITY-AUTH-PRIVATE': OK, 'SECURITY-AUTH-ADMIN': BAD,
    'SECURITY-HEADER-X-CONTENT-TYPE-OPTIONS': OK, 'SECURITY-HEADER-CONTENT-SECURITY-POLICY': BAD,
    'SECURITY-COOKIES': BAD,
  });
});

test('@links จับลิงก์และรูปเสีย', async () => {
  assert.deepEqual(await run('@links'), { 'LINKS-ALL': BAD });
  const text = readFileSync(`${root}/reports/fixture/results.json`, 'utf8');
  assert.match(text, /404 http:\/\/127\.0\.0\.1:4599\/dead-link/);
  assert.match(text, /รูปเสีย http:\/\/127\.0\.0\.1:4599\/dead\.png/);
});

test('@visual รอบแรกเก็บ baseline รอบสองผ่าน หน้าตาเปลี่ยนแล้วพัง', async () => {
  rmSync(`${root}/snapshots/fixture`, { recursive: true, force: true });
  assert.deepEqual(await run('@visual'), { 'VISUAL-HOME': 'skipped' });
  assert.deepEqual(await run('@visual'), { 'VISUAL-HOME': OK });
  look.color = 'tomato';
  try { assert.deepEqual(await run('@visual'), { 'VISUAL-HOME': BAD }); } finally { look.color = 'white'; }
});

test('@api จับ API ที่ไม่ตรวจ token และโครงสร้างผิด', async () => {
  assert.deepEqual(await run('@api'), { 'API-ITEMS': OK, 'API-ITEMS-NO-TOKEN': OK, 'API-ITEMS-PAGE': OK, 'API-LEAKY': BAD, 'API-LEAKY-NO-TOKEN': BAD });
});

test('report เขียน bug report ครบหัวข้อและไม่เผยความลับ', async () => {
  const { code, out } = await bot('report');
  assert.equal(code, 0, out);
  const files = readdirSync(`${root}/reports/bugs`).filter(f => /^BUG-FX-.*\.md$/.test(f));
  assert.equal(files.length, 2);
  const text = files.map(f => readFileSync(`${root}/reports/bugs/${f}`, 'utf8')).join('\n');
  for (const h of ['ความรุนแรง:** Critical', 'ขั้นตอนทำซ้ำ', 'คาดหวัง', 'ที่เกิดขึ้นจริง', 'chromium']) assert.ok(text.includes(h), h);
  assert.ok(!text.includes(TOKEN) && !text.includes(PASSWORD));
});
