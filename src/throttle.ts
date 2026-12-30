import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const PAGE_DELAY_MS = 1000;
const dir = join(tmpdir(), 'bot-tester-throttle');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * รอคิวก่อนเปิดหน้าใหม่ ห่างกันอย่างน้อย 1 วินาทีต่อ host
 * ใช้ไฟล์ล็อกร่วมกัน จึงนับรวมทุก worker ไม่ใช่แยกกันนับ
 */
export async function throttle(url: string) {
  mkdirSync(dir, { recursive: true });
  const name = join(dir, new URL(url).host.replace(/[^\w.-]/g, '_'));
  const lock = `${name}.lock`;
  for (;;) {
    try { mkdirSync(lock); break; } catch {
      // ล็อกค้างจาก process ที่ถูกปิดกลางทาง
      try { if (Date.now() - statSync(lock).mtimeMs > 5000) rmSync(lock, { recursive: true, force: true }); } catch { /* คนอื่นลบไปแล้ว */ }
      await sleep(20);
    }
  }
  let slot = Date.now();
  try {
    let next = 0;
    try { next = Number(readFileSync(name, 'utf8')) || 0; } catch { /* ครั้งแรก */ }
    slot = Math.max(slot, next);
    writeFileSync(name, String(slot + PAGE_DELAY_MS));
  } finally { rmSync(lock, { recursive: true, force: true }); }
  await sleep(Math.max(0, slot - Date.now()));
}
