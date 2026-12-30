#!/usr/bin/env node
// bot = รัน bot-tester ใน Docker: เปิด Docker, build image, เปิดหน้า UI ให้เอง และ Ctrl+C แล้วหยุด container
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { isatty } from 'node:tty';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const UI_NAME = 'bot-tester-ui';
const args = process.argv.slice(2);
const isUi = !args.length || args[0] === 'ui';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const quiet = (cmd, a) => { const r = spawnSync(cmd, a, { encoding: 'utf8' }); return { ok: r.status === 0, out: (r.stdout ?? '').trim(), missing: r.error?.code === 'ENOENT' }; };
const fail = msg => { console.error(msg); process.exit(1); };

async function ensureDocker() {
  const ready = () => quiet('docker', ['info', '--format', '{{.ServerVersion}}']);
  const first = ready();
  if (first.missing) fail('ยังไม่มี Docker ติดตั้ง Docker Desktop ก่อน: https://www.docker.com/products/docker-desktop/\nหรือรันแบบไม่ใช้ Docker: npx playwright install แล้ว npx bot-tester');
  if (first.ok) return;
  console.log('กำลังเปิด Docker…');
  if (process.platform === 'darwin') quiet('open', ['-a', 'Docker']); else quiet('docker', ['desktop', 'start']);
  for (let i = 0; i < 90; i++) { await sleep(2000); if (ready().ok) return; }
  fail('Docker ยังไม่พร้อม เปิด Docker Desktop เองแล้วลองใหม่');
}

/** tag มาจากเนื้อหา Dockerfile และ lockfile: อัปเดต dependency แล้ว build ใหม่เอง */
function ensureImage() {
  const { '': root, ...packages } = JSON.parse(readFileSync(`${ROOT}/package-lock.json`, 'utf8')).packages; // ไม่รวมเลขเวอร์ชันของบอทเอง
  const deps = JSON.stringify([root.dependencies, root.devDependencies, packages]);
  const tag = `bot-tester:${createHash('sha256').update(readFileSync(`${ROOT}/Dockerfile`)).update(deps).digest('hex').slice(0, 12)}`;
  if (quiet('docker', ['image', 'inspect', tag]).ok) return tag;
  console.log('กำลังเตรียม Docker image ครั้งแรก (มีเบราว์เซอร์ 3 ตัว ขนาดหลาย GB อาจใช้เวลาหลายนาที)…');
  const version = packages['node_modules/@playwright/test'].version;
  if (spawnSync('docker', ['build', '-t', tag, '--build-arg', `PLAYWRIGHT_VERSION=${version}`, ROOT], { stdio: 'inherit' }).status !== 0) fail('build image ไม่สำเร็จ ดูข้อความด้านบน');
  return tag;
}

const listen = port => new Promise((ok, no) => {
  const s = createServer().once('error', no).listen(port, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
});
const freePort = port => listen(port).catch(() => listen(0));

function openBrowser(url) {
  if (process.env.BOT_NO_OPEN) return;
  const [cmd, a] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

async function main() {
  // k6 มี container ของตัวเองอยู่แล้ว
  if (args[0] === 'k6') process.exit(spawnSync(process.execPath, [`${ROOT}/bin/bot-tester.mjs`, ...args], { stdio: 'inherit' }).status ?? 1);
  if (args.includes('--headed')) fail('ใน Docker เปิดหน้าต่างเบราว์เซอร์ไม่ได้ ใช้ --pick แทน หรือรันแบบไม่ใช้ Docker: npx bot-tester ' + args.join(' '));

  await ensureDocker();
  const image = ensureImage();
  if (args[0] === 'build') return;

  if (isUi) {
    const running = quiet('docker', ['ps', '-q', '--filter', `name=^${UI_NAME}$`]).out;
    if (running) {
      const port = quiet('docker', ['port', UI_NAME]).out.split('\n').map(l => /^(\d+)\/tcp -> 127\.0\.0\.1:\1$/.exec(l.trim())?.[1]).filter(Boolean).sort()[0];
      const url = `http://127.0.0.1:${port}/`;
      console.log(`เปิดอยู่แล้วที่ ${url}\nถ้าอยากปิด: กด Ctrl+C ในหน้าต่างเดิม หรือ docker stop ${UI_NAME}`);
      openBrowser(url);
      return;
    }
  }

  const name = isUi ? UI_NAME : `bot-tester-${process.pid}`;
  const uiPort = await freePort(4600);
  const pickPort = await freePort(uiPort + 1);
  const publish = [...(isUi ? [uiPort] : []), ...(isUi || args.includes('--pick') ? [pickPort] : [])];
  const child = spawn('docker', [
    'run', '--rm', '--init', '--name', name, '--shm-size', '1g',
    '-v', `${ROOT}:/app`,
    '-v', '/app/node_modules', // ใช้ dependency ใน image ไม่ใช่ของเครื่อง (คนละระบบปฏิบัติการ)
    ...publish.flatMap(p => ['-p', `127.0.0.1:${p}:${p}`]), // เฉพาะเครื่องนี้
    '--add-host', 'host.docker.internal:host-gateway',
    // Linux: ให้ไฟล์ผลรันเป็นของผู้ใช้ ไม่ใช่ root
    ...(process.platform === 'linux' ? ['--user', `${process.getuid()}:${process.getgid()}`, '-e', 'HOME=/tmp'] : []),
    '-e', `TZ=${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    '-e', 'BOT_NO_OPEN=1', '-e', `BOT_UI_PORT=${uiPort}`, '-e', `BOT_PICK_PORT=${pickPort}`,
    image, 'node', 'bin/bot-tester.mjs', ...args,
  ], { stdio: ['ignore', 'inherit', 'inherit'] });

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    // แยก process ไว้ ปิดหน้าต่าง terminal ทันทีก็ยังหยุด container ให้จนเสร็จ
    spawn('docker', ['stop', '-t', '3', name], { stdio: 'ignore', detached: true }).unref();
    console.log('\nกำลังหยุด container…');
  };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, stop);
  // terminal ถูกปิดโดยไม่มีสัญญาณมา (เจอบน macOS) ไม่เช็กแล้ว container จะค้าง
  process.stdout.on('error', stop);
  if (process.stdout.isTTY) setInterval(() => { if (!isatty(1)) stop(); }, 2000).unref();
  child.on('error', e => fail(e.message));
  child.on('close', code => {
    if (stopping) console.log('หยุด container แล้ว');
    process.exit(stopping ? 0 : code ?? 1);
  });

  if (isUi) {
    const url = `http://127.0.0.1:${uiPort}/`;
    for (let i = 0; i < 120 && !stopping; i++) {
      if (await fetch(url).then(r => r.ok, () => false)) { openBrowser(url); break; }
      await sleep(250);
    }
  }
}
await main();
