// หาความลับในไฟล์ที่กำลังจะ commit (ค่าเริ่มต้น) หรือทั้งประวัติ (--history)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import dotenv from 'dotenv';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const PATTERNS = {
  'GitHub token': /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/,
  'Discord webhook': /discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/,
  'Telegram bot token': /\b\d{8,10}:[\w-]{35}\b/,
  'AWS key': /\bAKIA[0-9A-Z]{16}\b/,
  'private key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'JWT': /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\./,
};
// ค่าจริงใน .env ห้ามไปโผล่ในไฟล์ไหน
const own = existsSync('.env') ? Object.entries(dotenv.parse(readFileSync('.env')))
  .filter(([k, v]) => /PASSWORD|TOKEN|SECRET|WEBHOOK|KEY/i.test(k) && v.length >= 6) : [];

const history = process.argv.includes('--history');
const diff = history ? git('log', '-p', '--all', '--no-color') : git('diff', '--cached', '--no-color');
const files = history ? git('log', '--all', '--name-only', '--pretty=') : git('diff', '--cached', '--name-only', '--diff-filter=d');

const found = [];
let file = '';
for (const line of diff.split('\n')) {
  if (line.startsWith('+++ ')) { file = line.slice(6); continue; }
  if (!line.startsWith('+')) continue;
  for (const [name, re] of Object.entries(PATTERNS)) if (re.test(line)) found.push(`${file}: ${name}`);
  for (const [k, v] of own) if (line.includes(v)) found.push(`${file}: ค่าของ ${k} จาก .env`);
}
for (const f of files.split('\n')) if (/(^|\/)\.env(\.(?!example$).*)?$/.test(f)) found.push(`${f}: ไฟล์ .env`);

if (found.length) {
  console.error(`พบความลับ ยกเลิก:\n${[...new Set(found)].map(f => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`ไม่พบความลับใน${history ? 'ประวัติ commit' : 'ไฟล์ที่จะ commit'}`);
