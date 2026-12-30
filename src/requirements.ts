import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isPriority, type Priority } from './cases.ts';
import type { Site } from './config.ts';

export type Rule =
  | { type: 'accept'; when: string; then: string }
  | { type: 'negative'; when: string; then: string }
  | { type: 'table'; when: Record<string, string>; then: string }
  | { type: 'range'; field: string; min?: number; max?: number; unit: string; then: string }
  | { type: 'state'; from: string; event: string; to: string };

export interface Requirement {
  id: string; title: string; priority?: Priority; types: string[];
  rules: Rule[]; fields: string[]; questions: string[]; unparsed: string[];
}
export interface RequirementDoc { title: string; inScope: string[]; outOfScope: string[]; requirements: Requirement[] }

export const TYPES = ['functional', 'smoke', 'api', 'visual', 'a11y', 'perf', 'security', 'links'];

export function parseRequirements(text: string): RequirementDoc {
  const doc: RequirementDoc = { title: '', inScope: [], outOfScope: [], requirements: [] };
  let req: Requirement | undefined;
  for (const line of text.split(/\r?\n/)) {
    const h1 = /^#\s+(.+)/.exec(line);
    if (h1) { doc.title = h1[1].trim(); continue; }
    const h2 = /^##\s+(.+)/.exec(line);
    if (h2) {
      const m = /^(REQ-[A-Z0-9]+-\d+)\s*:\s*(.+)/.exec(h2[1]);
      req = m ? { id: m[1], title: m[2].trim(), types: [], rules: [], fields: [], questions: [], unparsed: [] } : undefined;
      if (req) doc.requirements.push(req);
      continue;
    }
    const item = /^\s*[-*]\s+([^:]+?)\s*:\s*(.+)/.exec(line);
    if (!item) { if (req && /^\s*[-*]\s+\S/.test(line)) req.unparsed.push(line.trim()); continue; }
    const [, key, value] = item;
    if (!req) {
      if (/^(ไม่เทสต์|out of scope)$/i.test(key)) doc.outOfScope.push(value);
      else if (/^(เทสต์|in scope)$/i.test(key)) doc.inScope.push(value);
      continue;
    }
    const arrow = /^(.+?)\s*=>\s*(.+)$/.exec(value);
    if (/^(ความสำคัญ|priority)$/i.test(key)) { if (isPriority(value)) req.priority = value; else req.unparsed.push(line.trim()); }
    else if (/^(ประเภท|type)$/i.test(key)) req.types = value.split(',').map(s => s.trim().toLowerCase());
    else if (/^(ข้อมูล|data)$/i.test(key)) req.fields = value.split(',').map(s => s.trim());
    else if (/^(คำถาม|question)$/i.test(key)) req.questions.push(value);
    else if (/^(หมายเหตุ|note)$/i.test(key)) continue;
    else if (/^(เกณฑ์|accept)$/i.test(key) && arrow) req.rules.push({ type: 'accept', when: arrow[1], then: arrow[2] });
    else if (/^(ผิดพลาด|negative)$/i.test(key) && arrow) req.rules.push({ type: 'negative', when: arrow[1], then: arrow[2] });
    else if (/^(ตาราง|table)$/i.test(key) && arrow && arrow[1].split('&').every(p => p.includes('='))) {
      req.rules.push({ type: 'table', when: Object.fromEntries(arrow[1].split('&').map(p => p.split('=').map(s => s.trim()))), then: arrow[2] });
    } else if (/^(ช่วงค่า|range)$/i.test(key) && arrow && /^(.+?)\s+(\d*)\.\.(\d*)\s*(.*)$/.test(arrow[1])) {
      const [, field, min, max, unit] = /^(.+?)\s+(\d*)\.\.(\d*)\s*(.*)$/.exec(arrow[1])!;
      req.rules.push({ type: 'range', field, min: min ? Number(min) : undefined, max: max ? Number(max) : undefined, unit, then: arrow[2] });
    } else {
      const s = /^(สถานะ|state)$/i.test(key) && /^(.+?)\s*--(.+?)-->\s*(.+)$/.exec(value);
      if (s) req.rules.push({ type: 'state', from: s[1], event: s[2].trim(), to: s[3].trim() });
      else req.unparsed.push(line.trim());
    }
  }
  return doc;
}

export function loadRequirements(site: Site): RequirementDoc {
  const file = join(site.dir, 'requirements.md');
  if (!existsSync(file)) throw new Error(`ไม่มี ${file} (ดูวิธีเขียนใน sites/README.md)`);
  return parseRequirements(readFileSync(file, 'utf8'));
}

const VAGUE = /รวดเร็ว|เร็ว(?!ตาม)|ใช้งานง่าย|ง่าย|เหมาะสม|สวยงาม|เพียงพอ|บางครั้ง|โดยปกติ|อาจจะ|ฯลฯ|เป็นต้น|รอสรุป|\b(fast|quick(ly)?|easy|user[- ]?friendly|appropriate|reasonable|etc|tbd|sometimes|should probably)\b/i;

function combinations(values: Record<string, Set<string>>): Record<string, string>[] {
  return Object.entries(values).reduce<Record<string, string>[]>(
    (acc, [k, vs]) => acc.flatMap(a => [...vs].map(v => ({ ...a, [k]: v }))), [{}]);
}
const show = (w: Record<string, string>) => Object.entries(w).map(([k, v]) => `${k}=${v}`).join(' & ');

export interface Finding { req: string; kind: 'ไม่ชัด' | 'ขัดกัน' | 'ขาดข้อมูล' | 'คำถาม'; text: string }

/** หาจุดที่ requirement ไม่ชัดหรือขัดกันด้วยกฎตายตัว ความหมายที่ขัดกันแบบภาษาคนยังต้องให้คนอ่าน */
export function reviewRequirements(doc: RequirementDoc): Finding[] {
  const out: Finding[] = [];
  const ids = new Set<string>(), titles = new Map<string, string>();
  const ranges = new Map<string, { req: string; min?: number; max?: number }>();
  for (const r of doc.requirements) {
    const add = (kind: Finding['kind'], text: string) => out.push({ req: r.id, kind, text });
    if (ids.has(r.id)) add('ขัดกัน', `ใช้ ID ซ้ำ`);
    ids.add(r.id);
    if (titles.has(r.title)) add('ขัดกัน', `ชื่อซ้ำกับ ${titles.get(r.title)} เป็นเรื่องเดียวกันหรือไม่`);
    titles.set(r.title, r.id);
    if (!r.priority) add('ขาดข้อมูล', 'ยังไม่ระบุความสำคัญ (Critical/High/Medium/Low)');
    if (!r.types.length) add('ขาดข้อมูล', `ยังไม่ระบุประเภท (${TYPES.join(', ')})`);
    for (const t of r.types) if (!TYPES.includes(t)) add('ขาดข้อมูล', `ไม่รู้จักประเภท "${t}"`);
    if (r.types.includes('functional') && !r.rules.length) add('ขาดข้อมูล', 'ยังไม่มีเกณฑ์ตรวจรับ รู้ได้อย่างไรว่าทำงานถูกต้อง');

    const text = [r.title, ...r.rules.flatMap(x => (x.type === 'accept' || x.type === 'negative' ? [x.when, x.then] : [x.type === 'state' ? x.event : x.then]))].join(' ');
    const vague = VAGUE.exec(text);
    if (vague) add('ไม่ชัด', `คำว่า "${vague[0]}" วัดไม่ได้ ต้องการตัวเลขหรือเงื่อนไขอะไร`);
    for (const l of r.unparsed) add('ไม่ชัด', `อ่านบรรทัดนี้ไม่ออก: ${l}`);
    for (const q of r.questions) add('คำถาม', q);

    // Decision table: เงื่อนไขเดียวกันได้ผลต่างกัน และชุดค่าที่ยังไม่มีคำตอบ
    const tables = r.rules.filter(x => x.type === 'table');
    const groups = Map.groupBy(tables, t => Object.keys(t.when).sort().join('|'));
    for (const rows of groups.values()) {
      const seen = new Map<string, string>(), values: Record<string, Set<string>> = {};
      for (const row of rows) {
        const key = show(Object.fromEntries(Object.entries(row.when).sort()));
        if (seen.has(key) && seen.get(key) !== row.then) add('ขัดกัน', `${show(row.when)} ให้ผลสองแบบ: "${seen.get(key)}" กับ "${row.then}"`);
        seen.set(key, row.then);
        for (const [k, v] of Object.entries(row.when)) (values[k] ??= new Set()).add(v);
      }
      const missing = combinations(values).filter(c => !seen.has(show(Object.fromEntries(Object.entries(c).sort()))));
      if (missing.length) add('ขาดข้อมูล', `ยังไม่ระบุผลของ ${missing.length} กรณี: ${missing.slice(0, 5).map(show).join(' | ')}${missing.length > 5 ? ' | ...' : ''}`);
    }

    // State: เหตุการณ์เดียวกันไปสองสถานะ และเหตุการณ์ที่ไม่ได้บอกว่าทำอะไรในสถานะอื่น
    const states = r.rules.filter(x => x.type === 'state');
    const next = new Map<string, string>();
    for (const s of states) {
      const k = `${s.from}|${s.event}`;
      if (next.has(k) && next.get(k) !== s.to) add('ขัดกัน', `สถานะ "${s.from}" + "${s.event}" ไปได้ทั้ง "${next.get(k)}" และ "${s.to}"`);
      next.set(k, s.to);
    }
    const undefinedMoves = [...new Set(states.flatMap(s => [s.from, s.to]))]
      .flatMap(from => [...new Set(states.map(s => s.event))].filter(e => !next.has(`${from}|${e}`)).map(e => `"${from}" + "${e}"`));
    if (undefinedMoves.length) add('ขาดข้อมูล', `ยังไม่ระบุว่าเกิดอะไรเมื่อ ${undefinedMoves.slice(0, 5).join(', ')}`);

    for (const x of r.rules) {
      if (x.type !== 'range') continue;
      if (x.min === undefined || x.max === undefined) add('ขาดข้อมูล', `"${x.field}" ไม่มีค่า${x.min === undefined ? 'ต่ำสุด' : 'สูงสุด'}`);
      if (x.min !== undefined && x.max !== undefined && x.min > x.max) add('ขัดกัน', `"${x.field}" ค่าต่ำสุดมากกว่าค่าสูงสุด`);
      const prev = ranges.get(x.field);
      if (prev && (prev.min !== x.min || prev.max !== x.max)) add('ขัดกัน', `ช่วงของ "${x.field}" ไม่ตรงกับ ${prev.req}`);
      ranges.set(x.field, { req: r.id, min: x.min, max: x.max });
    }
  }
  return out;
}
