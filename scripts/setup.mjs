// ติดตั้งลงเครื่อง: npm install && npm run setup (รันซ้ำได้ ไม่ทับ .env เดิม)
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';

const node = (...args) => spawnSync(process.execPath, args, { stdio: 'inherit' }).status === 0;
const npm = process.env.npm_execpath;
if (!npm) { console.error('ใช้คำสั่ง: npm run setup'); process.exit(1); }
if (Number(process.versions.node.split('.')[0]) < 22) { console.error(`ต้องใช้ Node.js 22 ขึ้นไป เครื่องนี้เป็น ${process.version}`); process.exit(1); }

console.log('1/3 ไฟล์ .env');
if (existsSync('.env')) console.log('มีอยู่แล้ว ไม่แตะ');
else { copyFileSync('.env.example', '.env'); console.log('สร้างจาก .env.example แล้ว อย่าลืมกรอกรหัสผ่านที่ต้องใช้'); }

console.log('2/3 คำสั่ง bot');
const linked = node(npm, 'link', '--no-audit', '--no-fund');
if (!linked) console.log('เพิ่มคำสั่งกลางไม่ได้ (มักเป็นเรื่องสิทธิ์ของโฟลเดอร์ npm) ใช้ในโฟลเดอร์นี้แทนได้: npm run ui');

console.log('3/3 Docker image');
if (!node('bin/bot.mjs', 'build')) process.exit(1);
console.log(`\nเสร็จแล้ว ${linked ? 'เปิด terminal ที่ไหนก็ได้ แล้วพิมพ์: bot' : 'เปิดด้วย: npm run ui'}`);
