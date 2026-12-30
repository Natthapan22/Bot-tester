import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PRIORITIES } from './cases.ts';
import type { Bug } from './bugs.ts';
import { ROOT, type Site } from './config.ts';
import type { ExploreResult } from './explore.ts';
import type { Trace } from './plan.ts';
import { redact } from './redact.ts';
import { reportDir, type RunResult, type Status } from './results.ts';

type Counts = Record<Status, number>;
interface HistoryEntry extends Counts { at: string; scope: string; failedTests: string[] }
export interface Summary { counts: Counts; percent: number; previous?: HistoryEntry; broke: string[]; fixed: string[]; covered: number; requirements: number; file: string }

const rate = (c: Counts) => { const ran = c.passed + c.flaky + c.failed; return ran ? Math.round(((c.passed + c.flaky) / ran) * 1000) / 10 : 0; };
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function writeSummary(site: Site, run: RunResult, bugs: Bug[], explored: ExploreResult | null, trace: Trace[]): Summary {
  const counts: Counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
  run.tests.forEach(t => counts[t.status]++);
  const name = (t: { title: string; project: string }) => `${t.title} [${t.project}]`;
  const failedTests = run.tests.filter(t => t.status === 'failed').map(name);

  // เทียบเฉพาะรอบที่รันชุดและเบราว์เซอร์เดียวกัน
  const scope = `${run.tag} ${[...new Set(run.tests.map(t => t.project))].sort().join(',')}`;
  const historyFile = join(reportDir(site), 'history.json');
  const history: HistoryEntry[] = existsSync(historyFile) ? JSON.parse(readFileSync(historyFile, 'utf8')) : [];
  const older = history.filter(h => h.at !== run.startedAt);
  const previous = older.filter(h => h.scope === scope).at(-1);
  mkdirSync(reportDir(site), { recursive: true });
  writeFileSync(historyFile, JSON.stringify([...older, { at: run.startedAt, scope, ...counts, failedTests }].slice(-100), null, 2));

  const broke = previous ? failedTests.filter(t => !previous.failedTests.includes(t)) : [];
  const ran = new Set(run.tests.filter(t => t.status !== 'skipped').map(name));
  const fixed = previous ? previous.failedTests.filter(t => ran.has(t) && !failedTests.includes(t)) : [];
  const reqs = trace.filter(r => !r.status.startsWith('ไม่เทสต์'));
  const covered = reqs.filter(r => r.automated.length).length;

  const status = (r: Trace) => {
    const mine = run.tests.filter(t => t.ids.some(id => r.automated.includes(id)));
    if (mine.some(t => t.status === 'failed')) return ['bad', 'พัง'];
    if (mine.some(t => t.status === 'passed' || t.status === 'flaky')) return ['ok', 'ผ่าน'];
    return ['', 'ไม่ได้รันรอบนี้'];
  };
  const delta = (k: Status) => { const d = previous ? counts[k] - previous[k] : 0; return d ? ` <small>(${d > 0 ? '+' : ''}${d})</small>` : ''; };
  const ul = (xs: string[], none: string) => (xs.length ? `<ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="muted">${none}</p>`);
  const table = (head: string[], rows: string[][]) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const time = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  const percent = rate(counts);
  const perf = run.tests.flatMap(t => t.notes.filter(n => n.type === 'perf').map(n => [esc(t.title), esc(n.text)]));

  const file = join(reportDir(site), 'summary.html');
  writeFileSync(file, redact(`<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>สรุปผลเทสต์ ${esc(site.name)}</title>
<style>
:root{--ink:#1c2430;--muted:#5b6675;--line:#d9dee6;--bg:#f5f6f8;--ok:#1a7f4b;--bad:#b42318;--warn:#8a5a00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,"Noto Sans Thai",Thonburi,"Leelawadee UI",sans-serif}
main{max-width:1000px;margin:auto;padding:24px 16px 64px}h1{margin:0;font-size:1.6rem}h2{margin:36px 0 10px;font-size:1.15rem}
.muted,small{color:var(--muted)}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:20px 0;padding:0}
.cards div{background:#fff;border:1px solid var(--line);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column-reverse}.cards dt{color:var(--muted);font-size:.9rem}.cards dd{margin:0;font-size:1.6rem;font-weight:700;font-variant-numeric:tabular-nums}
.ok{color:var(--ok);font-weight:600}.bad{color:var(--bad);font-weight:600}.warn{color:var(--warn);font-weight:600}
.scroll{overflow-x:auto;background:#fff;border:1px solid var(--line);border-radius:8px}table{border-collapse:collapse;width:100%;font-size:.93rem}th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}tr:last-child td{border-bottom:0}th{color:var(--muted);font-weight:600;white-space:nowrap}
a{color:#0b5cad}li{overflow-wrap:anywhere}code{background:#e9ecf1;padding:1px 5px;border-radius:4px}
</style></head><body><main>
<h1>สรุปผลเทสต์: ${esc(site.name)}</h1>
<p class="muted">${esc(site.baseURL)} · ชุด ${esc(run.tag)} · ${time(run.startedAt)} · ใช้เวลา ${Math.round(run.durationMs / 1000)} วินาที</p>
<dl class="cards">
<div><dt>ผ่าน (ไม่นับที่ข้าม)</dt><dd>${percent}%</dd></div>
<div><dt>ผ่าน</dt><dd class="ok">${counts.passed}${delta('passed')}</dd></div>
<div><dt>พัง</dt><dd class="${counts.failed ? 'bad' : ''}">${counts.failed}${delta('failed')}</dd></div>
<div><dt>ไม่นิ่ง (flaky)</dt><dd class="${counts.flaky ? 'warn' : ''}">${counts.flaky}${delta('flaky')}</dd></div>
<div><dt>ข้าม</dt><dd>${counts.skipped}${delta('skipped')}</dd></div>
<div><dt>requirement ที่มีเทสต์</dt><dd>${covered}/${reqs.length}</dd></div>
</dl>
<h2>เทียบกับรอบก่อน</h2>
${previous ? `<p>รอบก่อน ${time(previous.at)}: ผ่าน ${rate(previous)}% รอบนี้ ${percent}%</p><h3>เพิ่งพัง</h3>${ul(broke, 'ไม่มี')}<h3>หายแล้ว</h3>${ul(fixed, 'ไม่มี')}` : '<p class="muted">ยังไม่มีรอบก่อนที่รันชุดและเบราว์เซอร์เดียวกัน</p>'}
<h2>บั๊ก (${bugs.length})</h2>
${bugs.length ? table(['ความรุนแรง', 'บั๊ก', 'พบที่', 'สถานะ'], bugs.map(b => [`<span class="${PRIORITIES.indexOf(b.severity) < 2 ? 'bad' : 'warn'}">${b.severity}</span>`, `<a href="../bugs/${b.id}.md">${b.id}</a><br>${esc(b.title)}`, esc(b.where.join(', ')), b.known ? `รู้อยู่แล้ว: ${esc(b.known)}` : '<span class="bad">ใหม่</span>'])) : '<p class="muted">ไม่พบบั๊ก</p>'}
<h2>เทสต์ที่ไม่นิ่ง (พังแล้วผ่านเมื่อรันซ้ำ)</h2>
${ul(run.tests.filter(t => t.status === 'flaky').map(name), 'ไม่มี')}
<h2>ความครอบคลุม requirement</h2>
${table(['Requirement', 'ความสำคัญ', 'อัตโนมัติ/ทั้งหมด', 'ผลรอบนี้'], trace.map(r => { const [cls, text] = status(r); return [`${r.req.id}<br>${esc(r.req.title)}`, r.req.priority ?? '-', `${r.automated.length}/${r.cases.length}`, r.status.startsWith('ไม่เทสต์') ? esc(r.status) : `<span class="${cls}">${text}</span>`]; }))}
${perf.length ? `<h2>Performance (ค่าที่วัดได้/เกณฑ์)</h2>${table(['หน้า', 'ค่า'], perf)}` : ''}
<h2>สำรวจอัตโนมัติ</h2>
${explored ? `<p>${time(explored.startedAt)}: ${explored.pages.length} หน้า ${explored.actions} การกระทำ พบ ${explored.problems.length} ปัญหา</p>${explored.failed.length ? `<p class="bad">สำรวจไม่สำเร็จ ${explored.failed.length} หน้า ผลไม่ครบ</p>${ul(explored.failed, '')}` : ''}${explored.skipped.length ? `<p class="muted">ปุ่มต้องห้ามที่ไม่กด: ${esc(explored.skipped.join(', '))}</p>` : ''}` : '<p class="muted">ยังไม่ได้รัน explore</p>'}
<p class="muted">รายละเอียดทุกเทสต์: <code>npx playwright show-report playwright-report/${esc(site.name)}</code></p>
</main></body></html>
`));
  return { counts, percent, previous, broke, fixed, covered, requirements: reqs.length, file: relative(ROOT, file) };
}
