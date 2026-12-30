import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import dotenv from 'dotenv';
import { addSite, type NewSite } from './add-site.ts';
import { ROOT, loadSite, missingEnv, siteNames } from './config.ts';
import { removeSite } from './remove-site.ts';
import { MAX_PAGES } from './scan.ts';
import { OWNED_ONLY, TAGS } from './suites.ts';

/** ตั้งโดย bin/bot.mjs เมื่อรันใน Docker */
const { BOT_DOCKER, BOT_UI_PORT, BOT_PICK_PORT } = process.env;
const PORT = Number(BOT_UI_PORT ?? 4600);
// ใน container ต้องรับจากข้างนอกได้ ฝั่งเครื่องจริงเปิดพอร์ตให้เฉพาะ 127.0.0.1
const HOST = BOT_DOCKER ? '0.0.0.0' : '127.0.0.1';
const COMMANDS = ['scan', 'all', 'run', 'pick', 'explore', 'plan', 'design', 'report'];
const PROJECTS = ['chromium', 'firefox', 'webkit', 'iphone-13', 'pixel-7'];
/** โฟลเดอร์ผลรันที่เปิดดูผ่านหน้าเว็บได้ นอกนั้นไม่ได้ (เช่น .env) */
const PUBLIC = ['reports', 'playwright-report', 'docs'];
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.webm': 'video/webm', '.zip': 'application/zip', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.ttf': 'font/ttf',
};

// เปลี่ยนทุกครั้งที่เปิด เว็บอื่นในเบราว์เซอร์เดียวกันจึงสั่งรันแทนเราไม่ได้
const token = randomBytes(24).toString('hex');
let child: ChildProcess | undefined;
let stopped = false;
let job: { title: string; code: number | null } | undefined;
let log = '';
const viewers = new Set<ServerResponse>();

const event = (res: ServerResponse, type: string, data: unknown) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
const broadcast = (type: string, data: unknown) => viewers.forEach(v => event(v, type, data));
const write = (chunk: string) => {
  const text = chunk.replace(/\u001b\[[\d;]*[A-Za-z]/g, '');
  log = (log + text).slice(-500_000);
  broadcast('log', text);
};

async function state() {
  dotenv.config({ path: join(ROOT, '.env'), quiet: true }); // เผื่อเพิ่งกรอก .env ระหว่างเปิดหน้านี้
  const sites = await Promise.all(siteNames().map(async name => {
    try {
      const s = await loadSite(name, true);
      const has = (p: string) => (existsSync(join(ROOT, p)) ? `/${p}` : null);
      return {
        name, baseURL: s.baseURL, owned: s.owned, explore: !!s.explore, missing: missingEnv(s),
        links: { scan: has(`reports/${name}/scan.html`), summary: has(`reports/${name}/summary.html`), tests: has(`playwright-report/${name}/index.html`), plan: has(`docs/${name}/test-plan.md`), cases: has(`docs/${name}/test-cases.csv`) },
      };
    } catch (e) { return { name, error: e instanceof Error ? e.message : String(e) }; }
  }));
  return { sites, tags: TAGS, ownedOnly: OWNED_ONLY, projects: PROJECTS, docker: !!BOT_DOCKER, pickUrl: BOT_DOCKER ? `http://127.0.0.1:${BOT_PICK_PORT}/` : null, job, running: !!child };
}

const exec = (args: string[]) => new Promise<number>(done => {
  child = spawn(process.execPath, [join(ROOT, 'bin/bot-tester.mjs'), ...args], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FORCE_COLOR: '0' },
    detached: process.platform !== 'win32', // เป็นหัวหน้ากลุ่ม จะได้หยุดเบราว์เซอร์ลูกพร้อมกัน
  });
  child.stdout!.setEncoding('utf8').on('data', write);
  child.stderr!.setEncoding('utf8').on('data', write);
  child.on('error', e => write(`${e.message}\n`));
  child.on('close', code => done(code ?? 1));
});

function stop() {
  if (!child?.pid) return;
  stopped = true;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else try { process.kill(-child.pid, 'SIGTERM'); } catch { /* จบไปก่อนแล้ว */ }
}

async function start(input: Record<string, unknown>) {
  const { site, command, tag, headed } = input;
  const projects = Array.isArray(input.projects) ? input.projects : [];
  if (typeof site !== 'string' || !siteNames().includes(site)) return 'ไม่มีเว็บนี้';
  if (typeof command !== 'string' || !COMMANDS.includes(command)) return 'ไม่รู้จักคำสั่ง';
  if (typeof tag !== 'string' || !(TAGS as readonly string[]).includes(tag)) return 'ไม่รู้จักชุดเทสต์';
  if (projects.some(p => !PROJECTS.includes(p))) return 'ไม่รู้จักเบราว์เซอร์';

  const args = [command === 'pick' ? 'run' : command, '--site', site];
  if (command === 'pick') args.push('--pick');
  if (command === 'scan') {
    if (!Number.isInteger(input.pages) || (input.pages as number) < 1 || (input.pages as number) > MAX_PAGES) return `จำนวนหน้าต้องเป็น 1 ถึง ${MAX_PAGES}`;
    args.push('--pages', String(input.pages));
    if (input.interact === true) args.push('--interact');
  }
  if (command === 'run' || command === 'all') {
    args.push('--tag', tag, ...projects.flatMap(p => ['--project', p]));
    if (headed === true) args.push('--headed');
  }
  log = '';
  stopped = false;
  job = { title: `bot-tester ${args.join(' ')}`, code: null };
  broadcast('start', job);
  void (async () => {
    const began = Date.now();
    let code = await exec(args);
    const results = join(ROOT, 'reports', site, 'results.json');
    const fresh = existsSync(results) && statSync(results).mtimeMs >= began; // ไม่เอาผลเก่ามาสรุปถ้ารอบนี้เริ่มไม่ได้
    // กด "รันเทสต์" แล้วได้สรุปเลย ไม่ต้องกดอีกปุ่ม
    if (command === 'run' && !stopped && fresh) code = Math.max(code, await exec(['report', '--site', site]));
    child = undefined;
    job = { ...job!, code };
    broadcast('end', { ...job, stopped });
  })();
  return null;
}

async function handle(req: IncomingMessage, res: ServerResponse, port: number) {
  const send = (status: number, body: string | Buffer, type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN' });
    res.end(body);
  };
  // กัน DNS rebinding: ตอบเฉพาะเมื่อเรียกด้วยที่อยู่ของเครื่องนี้ตรงๆ
  if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host ?? '')) return send(403, 'forbidden');
  const path = decodeURIComponent(new URL(req.url!, 'http://localhost').pathname);

  if (req.method === 'POST') {
    if (req.headers['x-token'] !== token) return send(403, 'forbidden');
    if (path === '/api/stop') { stop(); return send(204, ''); }
    if (!['/api/run', '/api/sites', '/api/sites/remove'].includes(path)) return send(404, 'not found');
    if (path !== '/api/sites' && child) return send(409, 'มีงานกำลังรันอยู่');
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 10_000) return send(413, 'too large'); }
    const input = JSON.parse(body);
    if (path === '/api/sites') {
      const site: NewSite = {
        url: String(input.url ?? ''), name: String(input.name ?? ''), authorized: input.authorized === true, owned: input.owned === true,
        localPorts: Array.isArray(input.localPorts) ? input.localPorts.map(Number) : [],
      };
      try { return send(201, await addSite(site)); } catch (e) { return send(400, e instanceof Error ? e.message : String(e)); }
    }
    if (path === '/api/sites/remove') {
      try { return send(200, await removeSite(String(input.name ?? ''))); } catch (e) { return send(400, e instanceof Error ? e.message : String(e)); }
    }
    const error = await start(input);
    return error ? send(400, error) : send(202, '');
  }
  if (path === '/') return send(200, readFileSync(new URL('./ui.html', import.meta.url), 'utf8').replace('__TOKEN__', token), 'text/html; charset=utf-8');
  if (path === '/api/state') return send(200, JSON.stringify(await state()), 'application/json');
  if (path === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    event(res, 'reset', { log, job, running: !!child });
    viewers.add(res);
    res.on('close', () => viewers.delete(res));
    return;
  }
  const file = resolve(ROOT, `.${path}`);
  if (!PUBLIC.some(d => file.startsWith(join(ROOT, d) + sep)) || !existsSync(file) || !statSync(file).isFile()) return send(404, 'not found');
  return send(200, readFileSync(file), MIME[extname(file)] ?? 'application/octet-stream');
}

function openBrowser(url: string) {
  if (process.env.BOT_NO_OPEN) return;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}

/** เปิดหน้าเลือกเทสต์ในเครื่องนี้ คืนค่าเมื่อปิดด้วย Ctrl+C */
export function ui(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer((req, res) => {
      handle(req, res, (server.address() as AddressInfo).port).catch(() => { if (!res.headersSent) res.writeHead(400); res.end(); });
    });
    server.on('error', (e: NodeJS.ErrnoException) => (e.code === 'EADDRINUSE' && !BOT_DOCKER ? server.listen(0, HOST) : fail(e)));
    server.on('listening', () => {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      console.log(`เปิดหน้าเลือกเทสต์: ${url}\nปิดด้วย Ctrl+C`);
      openBrowser(url);
    });
    const quit = () => { stop(); server.close(); server.closeAllConnections(); done(0); };
    process.once('SIGINT', quit).once('SIGTERM', quit);
    server.listen(PORT, HOST); // เฉพาะเครื่องนี้ คนในวงแลนเปิดไม่ได้
  });
}
