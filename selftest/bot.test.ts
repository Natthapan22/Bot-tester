import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, request } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isForbidden } from '../src/forbidden.ts';
import { PASSWORD, PORT, TOKEN, hits, look, served, server } from './server.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, BOT_SITES_DIR: 'selftest/sites', FIXTURE_TOKEN: TOKEN, FIXTURE_PASSWORD: PASSWORD,
  // ปิดของจริงใน .env ไม่ให้เทสต์ส่งออกไปข้างนอก
  DISCORD_WEBHOOK_URL: '', TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GITHUB_ISSUES: 'false', GITHUB_TOKEN: '', GITHUB_REPOSITORY: '', GITHUB_STEP_SUMMARY: '' };
function bot(this: { env?: Record<string, string>; site?: string } | void, ...args: string[]) {
  const { env: extra, site = 'fixture' } = (this ?? {}) as { env?: Record<string, string>; site?: string };
  return new Promise<{ code: number; out: string }>(done => execFile(process.execPath, ['bin/bot-tester.mjs', ...args, '--site', site], { cwd: root, env: { ...env, ...extra }, maxBuffer: 1 << 26 },
    (e, stdout, stderr) => done({ code: e ? Number(e.code) : 0, out: stdout + stderr })));
}

/** รันชุดเดียวบน chromium แล้วคืนสถานะของแต่ละ test case */
async function run(tag: string) {
  const { out } = await bot('run', '--tag', tag, '--project', 'chromium');
  const map: Record<string, string> = {};
  const walk = (s: any) => { for (const x of s.specs) map[x.title.split(' ')[0].replace(/^TC-FX-/, '')] = x.tests[0].status; s.suites?.forEach(walk); };
  try { JSON.parse(readFileSync(`${root}/reports/fixture/results.json`, 'utf8')).suites.forEach(walk); } catch { assert.fail(out); }
  return map;
}
const OK = 'expected', BAD = 'unexpected';

before(() => rmSync(join(tmpdir(), 'bot-tester-cache'), { recursive: true, force: true }));
before(() => new Promise<void>(r => server.listen(PORT, '127.0.0.1', r)));
after(() => { server.close(); server.closeAllConnections(); });

test('@smoke ผ่านรวมหน้าที่ต้องล็อกอิน', async () => {
  assert.deepEqual(await run('@smoke'), { 'SMOKE-HOME': OK, 'SMOKE-PRIVATE': OK });
});

test('@a11y จับ input ไม่มี label', async () => {
  assert.deepEqual(await run('@a11y'), { 'A11Y-HOME': OK, 'A11Y-NO-LABEL': BAD });
});

let perfLoads = 0; // @perf ต้องโหลดจริงทุกครั้ง
test('@perf จับหน้าที่ช้า', async () => {
  const before = served.data;
  assert.deepEqual(await run('@perf'), { 'PERF-HOME': OK, 'PERF-SLOW': BAD });
  perfLoads = served.data - before;
  assert.ok(perfLoads >= 3, 'ต้องไม่ใช้ไฟล์ที่เก็บไว้');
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

test('ไฟล์ใน reuseResponses โหลดจริงครั้งเดียวข้ามทุกเทสต์', () => {
  assert.equal(served.data - perfLoads, 1);
});

test('@api จับ API ที่ไม่ตรวจ token และโครงสร้างผิด', async () => {
  assert.deepEqual(await run('@api'), { 'API-ITEMS': OK, 'API-ITEMS-NO-TOKEN': OK, 'API-ITEMS-PAGE': OK, 'API-LEAKY': BAD, 'API-LEAKY-NO-TOKEN': BAD });
});

test('รอบที่เริ่มไม่ได้ ห้ามสรุปด้วยผลเก่า', async () => {
  const { code, out } = await bot.call({ env: { FIXTURE_PASSWORD: '' } }, 'all', '--tag', '@api', '--project', 'chromium');
  assert.equal(code, 1);
  assert.match(out, /ยังไม่ได้ตั้งค่าใน \.env: FIXTURE_PASSWORD/);
  assert.match(out, /ยังไม่มีผลเทสต์/);
  assert.doesNotMatch(out, /ผ่าน \d+/);
  await run('@api'); // คืนผลให้เทสต์ถัดไป
});

test('คำต้องห้าม', () => {
  for (const t of ['ลบบัญชี', 'Delete', 'btnDeleteAll', 'delete-item', 'user_delete', 'ชำระเงิน', 'Pay now', 'PayButton', 'ยืนยันคำสั่งซื้อ', 'Place order']) assert.ok(isForbidden(t), t);
  for (const t of ['กลับหน้าแรก', 'ค้นหา', 'Display', 'display-name', 'Continue', 'สลับลำดับ', 'Copy']) assert.ok(!isForbidden(t), t);
});

test('explore จับ error ได้ครบชนิดและไม่แตะปุ่มอันตราย', async () => {
  const { code, out } = await bot('explore');
  assert.equal(code, 1, out);
  const r = JSON.parse(readFileSync(`${root}/reports/fixture/explore.json`, 'utf8'));
  assert.deepEqual(r.failed, [], out);
  const kinds = new Set(r.problems.map((p: any) => p.kind));
  for (const k of ['หน้าขาว', 'script error', 'request 5xx', 'request 4xx', 'ล้นจอมือถือ']) assert.ok(kinds.has(k), `ไม่พบ ${k}\n${out}`);
  assert.ok(r.problems.some((p: any) => /อายุติดลบ/.test(p.message)), 'ค่าขอบในฟอร์มต้องทำให้เจอบั๊ก');
  assert.deepEqual(hits.filter(h => h.includes('/danger')), [], 'ห้ามมี request จากปุ่มหรือลิงก์อันตราย ทั้งจาก explore และ @links');
  assert.ok(r.skipped.includes('ตกลง'), 'ปุ่ม "ตกลง" ใน dialog ยืนยันการลบต้องถูกข้าม');
  assert.ok(!r.pages.some((u: string) => !u.startsWith('http://127.0.0.1')), 'ห้ามออกนอก allowlist');
});

test('scan ไล่ครบทั้งเว็บจาก URL เดียว รวมบั๊กซ้ำ และไม่กดอะไร', async () => {
  hits.length = 0;
  const { code, out } = await bot('scan');
  assert.equal(code, 1, out);
  const r = JSON.parse(readFileSync(`${root}/reports/fixture/explore.json`, 'utf8'));
  assert.deepEqual([r.failed, r.pending], [[], []], out);
  const has = (path: string) => r.pages.includes(`http://127.0.0.1:${PORT}${path}`);
  for (const p of ['/', '/more', '/item/8', '/deep/6', '/hidden', '/private']) assert.ok(has(p), `ไม่ได้เปิด ${p}`);
  assert.equal(new Set(r.pages).size, r.pages.length, 'ห้ามเปิดหน้าซ้ำ');
  assert.ok(!r.pages.some((u: string) => /utm_|#section/.test(u)));

  const find = (kind: string, text: RegExp) => r.problems.filter((p: any) => p.kind === kind && text.test(p.message));
  assert.equal(find('script error', /ราคาไม่ขึ้น/).length, 1, 'บั๊กเดียวกัน 8 หน้าต้องรวมเป็นตัวเดียว');
  assert.equal(find('script error', /ราคาไม่ขึ้น/)[0].pages.length, 8);
  assert.equal(find('script error', /บั๊กลึก/).length, 1);
  assert.equal(find('console error', /หน้าที่ซ่อน/).length, 1);
  assert.equal(find('หน้าขาว', /blank/).length, 1);
  assert.equal(find('ล้นจอมือถือ', /div/).length, 1);
  assert.equal(find('การเข้าถึง', /label/).length, 1);
  assert.deepEqual(find('ลิงก์เสีย', /dead-link/)[0].steps, [`ล็อกอินด้วยผู้ใช้ "tester"`, `เปิด http://127.0.0.1:${PORT}/`, `กดลิงก์ไป http://127.0.0.1:${PORT}/dead-link`]);
  assert.equal(find('ลิงก์เสีย', /file\.pdf/).length, 1);

  assert.equal(r.actions, 0);
  assert.ok(!hits.some(h => h.includes('/danger') || h.includes('/api/crash')), 'ค่าเริ่มต้นห้ามกดปุ่มหรือเปิดลิงก์ที่มีผล');
  const report = readFileSync(`${root}/reports/fixture/scan.html`, 'utf8');
  for (const t of ['เปิดครบทุกหน้าที่หาเจอ', 'สิ่งที่รอบนี้ยังไม่ได้ตรวจ', 'ราคาไม่ขึ้น']) assert.ok(report.includes(t), t);
  assert.ok(!report.includes(PASSWORD));
});

test('scan บอกตรงๆ เมื่อยังไม่ครบ และ --interact กดปุ่มแต่ไม่แตะของอันตราย', async () => {
  const few = await bot('scan', '--pages', '3');
  assert.match(few.out, /ยังไม่ครบทั้งเว็บ: พบอีก \d+ หน้า/);
  assert.match(readFileSync(`${root}/reports/fixture/scan.html`, 'utf8'), /ยังไม่ครบทั้งเว็บ: เปิด 3 จาก/);
  assert.equal((await bot('scan', '--pages', 'abc')).code, 1);
  hits.length = 0;
  const { out } = await bot('scan', '--interact');
  assert.ok(hits.includes('GET /api/crash'), out);
  assert.deepEqual(hits.filter(h => h.includes('/danger')), []);
});

test('report เขียน bug report ครบหัวข้อและไม่เผยความลับ', async () => {
  const { code, out } = await bot('report');
  assert.equal(code, 0, out);
  const files = readdirSync(`${root}/reports/bugs`).filter(f => /^BUG-FX-.*\.md$/.test(f));
  assert.ok(files.length > 5, String(files.length));
  const text = files.map(f => readFileSync(`${root}/reports/bugs/${f}`, 'utf8')).join('\n');
  for (const h of ['ความรุนแรง:** Critical', 'ขั้นตอนทำซ้ำ', 'คาดหวัง', 'ที่เกิดขึ้นจริง', 'chromium']) assert.ok(text.includes(h), h);
  assert.ok(!text.includes(TOKEN) && !text.includes(PASSWORD));
  const html = readFileSync(`${root}/reports/fixture/summary.html`, 'utf8');
  for (const h of ['เทียบกับรอบก่อน', 'ความครอบคลุม requirement', 'TC-FX-API-LEAKY']) assert.ok(html.includes(h), h);
});

test('ส่ง Discord และเปิด GitHub Issue ไม่ซ้ำ', async () => {
  const got: { url: string; body: any }[] = [];
  const issues: { title: string }[] = [];
  const api = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    if (req.method === 'POST') { got.push({ url: req.url!, body: JSON.parse(body) }); if (req.url!.endsWith('/issues')) issues.push(JSON.parse(body)); }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(req.method === 'GET' ? issues : {}));
  });
  await new Promise<void>(r => api.listen(4598, '127.0.0.1', r));
  try {
    const plain = { DISCORD_WEBHOOK_URL: 'http://127.0.0.1:4598/hook' };
    await bot.call({ env: plain }, 'report');
    assert.deepEqual(got.map(g => g.url), ['/hook'], 'ค่าเริ่มต้นต้องไม่เปิด issue');
    const gh = { GITHUB_TOKEN: 'x'.repeat(20), GITHUB_REPOSITORY: 'a/b', GITHUB_API_URL: 'http://127.0.0.1:4598' };
    await bot.call({ env: gh }, 'report', '--github-issues');
    const first = issues.length;
    assert.ok(first > 5);
    await bot.call({ env: gh }, 'report', '--github-issues');
    assert.equal(issues.length, first, 'รันซ้ำต้องไม่เปิด issue ซ้ำ');
  } finally { api.close(); api.closeAllConnections(); }
});

test('เจอ 429 แล้วหยุด บอกว่าบอทถี่ไป และไม่นับเป็นบั๊กของเว็บ', async () => {
  const env = { FIXTURE_LIMITED: '1' };
  const smoke = await bot.call({ env }, 'run', '--tag', '@smoke', '--project', 'chromium');
  assert.equal(smoke.code, 1);
  assert.match(smoke.out, /เว็บตอบ 429/);
  const { code, out } = await bot.call({ env }, 'explore');
  assert.equal(code, 1);
  assert.match(out, /หยุดสำรวจ: เว็บตอบ 429/);
  const r = JSON.parse(readFileSync(`${root}/reports/fixture/explore.json`, 'utf8'));
  assert.ok(!r.problems.some((p: any) => /^429/.test(p.message)));
});

test('UI สั่งรันได้ และกันเว็บอื่นสั่งแทน', async () => {
  let bin = '';
  const ui = spawn(process.execPath, ['bin/bot-tester.mjs'], { cwd: root, env: { ...env, BOT_NO_OPEN: '1' } });
  try {
    const url = await new Promise<string>((ok, no) => {
      ui.stdout.on('data', d => { const m = /http:\/\/127\.0\.0\.1:\d+\//.exec(String(d)); if (m) ok(m[0]); });
      ui.on('exit', () => no(new Error('UI ปิดตัวเอง')));
    });
    const token = /TOKEN = '(\w+)'/.exec(await (await fetch(url)).text())![1];
    const post = (body: object, t = token) => fetch(`${url}api/run`, { method: 'POST', headers: { 'x-token': t }, body: JSON.stringify(body) });
    const good = { site: 'fixture', command: 'run', tag: '@api', projects: ['chromium'] };

    assert.equal((await post(good, 'wrong')).status, 403, 'ไม่มี token ต้องสั่งไม่ได้');
    const rebind = await new Promise<number>(r => request(url, { headers: { host: 'evil.example' } }, res => { res.resume(); r(res.statusCode!); }).end());
    assert.equal(rebind, 403, 'Host อื่นต้องเปิดไม่ได้');
    for (const p of ['.env', 'package.json', 'reports/..%2f.env', 'reports/%2e%2e/.env']) assert.equal((await fetch(url + p)).status, 404, p);
    for (const bad of [{ site: '../x' }, { command: 'k6; ls' }, { tag: '--config=x' }, { projects: ['--headed'] }]) assert.equal((await post({ ...good, ...bad })).status, 400, JSON.stringify(bad));

    // เพิ่มเว็บจาก URL แล้วรันได้ทันที
    const add = (body: object, t = token) => fetch(`${url}api/sites`, { method: 'POST', headers: { 'x-token': t }, body: JSON.stringify(body) });
    const site = { url: `127.0.0.1:${PORT}`.replace(/^/, 'http://'), name: 'zz-added', authorized: true, owned: false, localPorts: [] };
    assert.equal((await add(site, 'wrong')).status, 403);
    for (const bad of [{ authorized: false }, { name: '../x' }, { name: 'bugs' }, { name: 'fixture' }, { url: 'file:///etc/passwd' }, { url: 'https://u:p@a.com' }, { localPorts: [0] }]) assert.equal((await add({ ...site, ...bad })).status, 400, JSON.stringify(bad));
    assert.equal((await add(site)).status, 201);
    assert.equal((await add(site)).status, 400, 'ชื่อซ้ำต้องไม่ทับของเดิม');
    assert.equal((await bot.call({ site: 'zz-added' }, 'run', '--tag', '@smoke', '--project', 'chromium')).code, 0);

    // ลบเว็บ: ออกจากรายการ กู้คืนได้ และเพิ่มชื่อเดิมกลับด้วย URL ใหม่ต้องไม่ได้ค่าเก่า
    const remove = (name: string, t = token) => fetch(`${url}api/sites/remove`, { method: 'POST', headers: { 'x-token': t }, body: JSON.stringify({ name }) });
    const listed = async () => (await (await fetch(`${url}api/state`)).json()).sites.find((s: any) => s.name === 'zz-added');
    assert.equal((await remove('zz-added', 'wrong')).status, 403);
    for (const bad of ['', '..', '../sites', 'ไม่มี']) assert.equal((await remove(bad)).status, 400, bad);
    assert.ok(await listed());
    const removed = await remove('zz-added');
    assert.equal(removed.status, 200);
    bin = await removed.text();
    assert.equal(await listed(), undefined);
    assert.ok(existsSync(`${root}/${bin}/sites/site.config.ts`));
    assert.ok(!existsSync(`${root}/reports/zz-added`));
    assert.equal((await add({ ...site, url: `http://127.0.0.1:${PORT}/safe-search/` })).status, 201);
    assert.match((await listed()).baseURL, /safe-search/);

    assert.equal((await post(good)).status, 202);
    assert.equal((await remove('zz-added')).status, 409, 'ห้ามลบระหว่างรัน');
    assert.equal((await post(good)).status, 409, 'รันซ้อนไม่ได้');
    let state: any;
    do { await new Promise(r => setTimeout(r, 300)); state = await (await fetch(`${url}api/state`)).json(); } while (state.running);
    assert.equal(state.job.code, 1, 'เว็บจำลองมีบั๊ก ต้องรายงานว่าพบปัญหา');
    const summary = await fetch(url.slice(0, -1) + state.sites[0].links.summary);
    assert.match(await summary.text(), /TC-FX-API-LEAKY/);
  } finally { ui.kill(); if (bin) rmSync(`${root}/${bin}`, { recursive: true, force: true }); rmSync(`${root}/selftest/sites/zz-added`, { recursive: true, force: true }); }
});
