import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT, SITES_DIR, loadSite, siteNames } from './config.ts';
import { isLocal } from './local.ts';

export interface NewSite { url: string; name: string; authorized: boolean; owned: boolean; localPorts: number[] }

/** แยกเป็นโฟลเดอร์ของเว็บกับหน้าแรก: https://a.com/app -> https://a.com/ + app */
export function splitUrl(input: string) {
  const text = input.trim();
  const scheme = /^(localhost|127\.|0\.0\.0\.0)/i.test(text) ? 'http' : 'https';
  let url: URL;
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `${scheme}://${text}`); } catch { throw new Error('URL ไม่ถูกต้อง ตัวอย่าง: https://myapp.com หรือ http://localhost:3000'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('ใช้ได้เฉพาะ http:// หรือ https://');
  if (url.username || url.password) throw new Error('อย่าใส่ชื่อผู้ใช้หรือรหัสผ่านใน URL');
  if (['0.0.0.0', '[::1]', 'host.docker.internal'].includes(url.hostname)) url.hostname = 'localhost';
  const baseURL = new URL('.', url).href;
  return { baseURL, path: url.href.slice(baseURL.length), hostname: url.hostname };
}

const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** ชื่อที่ชนกับโฟลเดอร์ของบอทเอง (tests/common, reports/bugs) */
const RESERVED = ['common', 'bugs'];

export async function addSite(input: NewSite): Promise<string> {
  const { name, owned } = input;
  if (!input.authorized) throw new Error('ต้องยืนยันก่อนว่าเป็นเจ้าของหรือได้รับอนุญาต');
  if (!NAME.test(name) || RESERVED.includes(name)) throw new Error('ชื่อใช้ได้เฉพาะ a-z 0-9 และ - (ห้ามใช้ common, bugs)');
  if (siteNames().includes(name)) throw new Error(`มีเว็บชื่อ ${name} อยู่แล้ว`);
  if (input.localPorts.some(p => !Number.isInteger(p) || p < 1 || p > 65535)) throw new Error('พอร์ตต้องเป็นตัวเลข 1 ถึง 65535');
  const { baseURL, path, hostname } = splitUrl(input.url);
  const local = isLocal(baseURL);

  // key ใช้ใน ID ของเคสและบั๊ก ห้ามซ้ำกับเว็บอื่น
  const used = new Set<string>();
  for (const n of siteNames()) await loadSite(n).then(s => used.add(s.key), () => undefined);
  const stem = name.replace(/-/g, '').toUpperCase().slice(0, 8);
  let key = stem;
  for (let i = 2; used.has(key); i++) key = `${stem}${i}`;

  const dir = join(SITES_DIR, name);
  const q = (v: unknown) => JSON.stringify(v); // ค่าจากผู้ใช้กลายเป็นข้อความเสมอ ไม่ใช่โค้ด
  const config = `import { defineSite } from '${relative(dir, join(ROOT, 'src/config.ts')).replaceAll('\\', '/')}';

export default defineSite({
  key: ${q(key)},
  baseURL: ${q(baseURL)},
  allowlist: ${q([hostname])},
  owned: ${owned}, // true = เปิด @perf @security และ k6 เฉพาะเว็บของตัวเอง
${local && input.localPorts.length ? `  localPorts: ${q(input.localPorts)}, // พอร์ตอื่นในเครื่องที่หน้าเว็บเรียก\n` : ''}
  pages: [
    // เพิ่มหน้าอื่นได้โดยคัดลอกบรรทัดนี้ แล้วเปลี่ยน key กับ path
    { key: 'home', path: ${q(path)}, ready: p => p.locator('body').filter({ hasText: /\\S/ }), smoke: true, a11y: true, visual: true${owned ? ', perf: true' : ''} },
  ],
  links: { maxPages: 10, external: false },
${owned ? `
  perf: { ttfbMs: 800, loadMs: 4000, lcpMs: 2500, inpMs: 200, cls: 0.1 },
  security: { headers: ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options'] },
` : ''}
  // เปิดเฉพาะเว็บทดสอบที่ข้อมูลเสียได้ เพราะบอทจะกดปุ่มและส่งฟอร์มจริง
  // explore: { maxDepth: 2, maxPages: 10, maxActions: 10 },
});
`;
  const reqs: [string, string, string][] = [
    ['หน้าหลักพร้อมใช้งาน', 'Critical', 'smoke'], ['ใช้งานได้ด้วยเทคโนโลยีช่วยเหลือ (WCAG 2 A/AA)', 'Medium', 'a11y'],
    ['หน้าตาไม่เปลี่ยนโดยไม่ตั้งใจ', 'Low', 'visual'], ['ลิงก์และรูปไม่เสีย', 'Medium', 'links'],
    ...(owned ? [['โหลดภายในเกณฑ์ Core Web Vitals', 'Medium', 'perf'], ['ความปลอดภัยพื้นฐาน', 'High', 'security']] as [string, string, string][] : []),
  ];
  const requirements = `# Requirements: ${name}\n\nเพิ่มสิ่งที่เว็บต้องทำได้ต่อท้าย วิธีเขียนอยู่ใน \`sites/README.md\`\n${reqs.map(([title, priority, type], i) => `\n## REQ-${key}-${String(i + 1).padStart(2, '0')}: ${title}\n- ความสำคัญ: ${priority}\n- ประเภท: ${type}\n`).join('')}`;

  mkdirSync(dir); // ไม่ใช้ recursive: ถ้ามีโฟลเดอร์อยู่แล้วต้อง error ไม่เขียนทับ
  try {
    writeFileSync(join(dir, 'site.config.ts'), config);
    writeFileSync(join(dir, 'requirements.md'), requirements);
    await loadSite(name, true);
  } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; }
  return name;
}
