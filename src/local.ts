import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import type { SiteInput } from './config.ts';

export const isLocal = (url: string) => /^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname);
const portOf = (u: URL) => Number(u.port || (u.protocol === 'https:' ? 443 : 80));

/** เตรียมให้เข้าเว็บที่รันในเครื่องได้ และหยุดตั้งแต่ต้นถ้าเว็บยังไม่เปิด แทนที่จะพังทีละเทสต์ */
export async function connectLocal(site: SiteInput) {
  if (!isLocal(site.baseURL)) return;
  if (process.env.BOT_DOCKER) {
    const ports = [...new Set([portOf(new URL(site.baseURL)), ...(site.localPorts ?? [])])];
    const child = spawn(process.execPath, [fileURLToPath(new URL('./forward.mjs', import.meta.url)), ...ports.map(String)], { stdio: ['ignore', 'pipe', 'ignore'] });
    process.on('exit', () => child.kill());
    const ready = await Promise.race([once(child.stdout, 'data').then(() => true), once(child, 'exit').then(() => false)]);
    if (!ready) throw new Error(`ใช้พอร์ต ${ports.join(', ')} ไม่ได้ ชนกับพอร์ตของบอท (4600, 4601) ให้เปิดเว็บที่พอร์ตอื่น`);
    child.stdout.destroy();
    child.unref();
  }
  try { await fetch(site.baseURL, { signal: AbortSignal.timeout(20_000) }); } catch {
    throw new Error(`เปิด ${site.baseURL} ไม่ได้ เช็กว่า\n  1. เปิดเว็บในเครื่องแล้ว และพอร์ตถูกต้อง\n  2. เว็บเปิดแบบ IPv4: Vite ใช้ "npm run dev -- --host 127.0.0.1"`);
  }
}
