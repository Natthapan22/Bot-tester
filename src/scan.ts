import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { bugsFromRun, writeBugs, type Bug } from './bugs.ts';
import { PRIORITIES } from './cases.ts';
import { ROOT, type Site } from './config.ts';
import { bugsFromExplore, crawl, printResult, saveExplore, type ExploreResult } from './explore.ts';
import { redact } from './redact.ts';
import { readResults, reportDir } from './results.ts';

export const DEFAULT_PAGES = 100;
export const MAX_PAGES = 2000;

/** ไล่ทุกหน้าจาก URL เดียว ค่าเริ่มต้นแค่เปิดดู ไม่กดและไม่กรอกอะไร */
export async function scan(site: Site, opts: { pages?: number; interact?: boolean } = {}): Promise<number> {
  const maxPages = opts.pages ?? DEFAULT_PAGES;
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > MAX_PAGES) throw new Error(`--pages ต้องเป็นตัวเลข 1 ถึง ${MAX_PAGES}`);
  const e = site.explore;
  const result = await crawl(site, {
    maxDepth: 50, maxPages, maxActions: opts.interact ? e?.maxActions ?? 10 : 0,
    user: site.login ? e?.user ?? Object.keys(site.users ?? {})[0] : undefined,
    forbidden: [...(e?.forbidden ?? []), 'logout', 'log out', 'sign out', 'signout', 'ออกจากระบบ'], // กดแล้วหน้าที่เหลือจะเข้าไม่ได้
    ignore: [...(e?.ignore ?? []), ...(site.links?.ignore ?? [])],
  }, 'scan', finish);
  finish(site, result);
  const code = printResult(site, result);
  if (result.pending.length) console.warn(`ยังไม่ครบทั้งเว็บ: พบอีก ${result.pending.length} หน้าที่ยังไม่ได้เปิด เพิ่มจำนวนหน้าแล้วสแกนใหม่`);
  console.log(`รายงาน: ${relative(ROOT, scanFile(site))}`);
  return code;
}

const scanFile = (site: Site) => join(reportDir(site), 'scan.html');

function finish(site: Site, result: ExploreResult) {
  saveExplore(site, result);
  const bugs = bugsFromExplore(site, result);
  const run = readResults(site);
  writeBugs(site, [...bugs, ...(run ? bugsFromRun(site, run) : [])]); // บั๊กจากเทสต์รอบก่อนยังอยู่
  mkdirSync(reportDir(site), { recursive: true });
  writeFileSync(scanFile(site), redact(html(site, result, bugs)));
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const list = (urls: string[]) => `<ul>${urls.map(u => `<li>${link(u)}</li>`).join('')}</ul>`;
const link = (u: string) => (/^https?:\/\//.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>` : esc(u));

function html(site: Site, r: ExploreResult, bugs: Bug[]): string {
  const problems = new Map(r.problems.map((p, i) => [bugs[i], p]));
  const sorted = [...bugs].sort((a, b) => PRIORITIES.indexOf(a.severity) - PRIORITIES.indexOf(b.severity) || Number(problems.get(a)!.kind === 'การเข้าถึง') - Number(problems.get(b)!.kind === 'การเข้าถึง') || problems.get(b)!.pages.length - problems.get(a)!.pages.length);
  const count = (s: string) => bugs.filter(b => b.severity === s).length;
  const time = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  const shot = (b: Bug) => { const f = `bugs/${b.id}/1-screenshot.png`; return existsSync(join(ROOT, 'reports', f)) ? `<a href="../${f}" target="_blank"><img src="../${f}" alt="ภาพหน้าจอตอนพบปัญหา" loading="lazy"></a>` : ''; };
  const complete = !!r.finishedAt && !r.pending.length && !r.failed.length;
  const gaps = [
    ...(r.finishedAt ? [] : ['ถูกหยุดกลางทาง ผลมีเท่าที่สแกนไปแล้ว']),
    ...(r.pending.length ? [`พบอีก ${r.pending.length} หน้าที่ยังไม่ได้เปิดเพราะครบจำนวนที่ตั้งไว้`] : []),
    ...(r.failed.length ? [`เปิดไม่สำเร็จ ${r.failed.length} หน้า`] : []),
    ...(r.linksSkipped ? [`ลิงก์ไฟล์และเว็บนอกอีก ${r.linksSkipped} ลิงก์ยังไม่ได้เช็ก`] : []),
    ...(r.filtered ? [`ลิงก์ตัวกรองหรือการเรียงของหน้าเดิมอีก ${r.filtered} แบบ (เปิดเป็นตัวอย่างหน้าละ 3)`] : []),
    ...(r.user ? [] : ['หน้าที่ต้องล็อกอิน (ยังไม่ได้ตั้งผู้ใช้ทดสอบ)']),
    ...(r.interact ? [] : ['ปุ่มและฟอร์ม (สแกนแบบเปิดดูอย่างเดียว)']),
    'ความถูกต้องของงาน เช่น ราคารวมผิด ข้อมูลไม่ตรง ข้อความสะกดผิด ต้องเขียนเทสต์เฉพาะหรือให้คนดู',
  ];
  return `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>สแกนทั้งเว็บ ${esc(site.name)}</title>
<style>
:root{--ink:#1c2430;--muted:#5b6675;--line:#d9dee6;--bg:#f5f6f8;--ok:#1a7f4b;--bad:#b42318;--warn:#8a5a00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,"Noto Sans Thai",Thonburi,"Leelawadee UI",sans-serif}
main{max-width:1000px;margin:auto;padding:24px 16px 64px}h1{margin:0;font-size:1.6rem}h2{margin:36px 0 10px;font-size:1.2rem}
.muted{color:var(--muted)}a{color:#0b5cad;overflow-wrap:anywhere}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:20px 0;padding:0}.cards div{background:#fff;border:1px solid var(--line);border-radius:8px;padding:12px 14px;display:flex;flex-direction:column-reverse}.cards dt{color:var(--muted);font-size:.9rem}.cards dd{margin:0;font-size:1.6rem;font-weight:700;font-variant-numeric:tabular-nums}
.Critical,.High{color:var(--bad)}.Medium{color:var(--warn)}.Low{color:var(--muted)}.ok{color:var(--ok)}
details{background:#fff;border:1px solid var(--line);border-radius:8px;margin-bottom:8px}summary{padding:12px 14px;cursor:pointer;overflow-wrap:anywhere}summary b{margin-right:8px}summary span{color:var(--muted);font-size:.9rem}
.body{padding:0 14px 14px}.body h3{margin:12px 0 4px;font-size:.95rem}.body ol,.body ul{margin:0;padding-left:22px;overflow-wrap:anywhere}pre{margin:0;padding:10px;background:var(--bg);border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
img{max-width:100%;max-height:320px;border:1px solid var(--line);border-radius:6px;margin-top:12px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.92rem}td,th{text-align:left;padding:7px 10px;border-top:1px solid var(--line);vertical-align:top}
</style></head><body><main>
<h1>สแกนทั้งเว็บ: ${esc(site.name)}</h1>
<p class="muted">${link(site.baseURL)} · ${time(r.startedAt)}${r.finishedAt ? ` · ใช้เวลา ${Math.max(1, Math.round((Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 60000))} นาที` : ''}</p>
<p><strong class="${complete ? 'ok' : 'Medium'}">${complete ? `เปิดครบทุกหน้าที่หาเจอ (${r.pages.length} หน้า)` : `ยังไม่ครบทั้งเว็บ: เปิด ${r.pages.length} จาก ${r.pages.length + r.pending.length} หน้าที่หาเจอ`}</strong></p>
<dl class="cards">
<div><dt>ปัญหาทั้งหมด</dt><dd>${bugs.length}</dd></div>
${PRIORITIES.map(p => `<div><dt>${p}</dt><dd class="${count(p) ? p : ''}">${count(p)}</dd></div>`).join('')}
<div><dt>ลิงก์อื่นที่เช็ก</dt><dd>${r.linksChecked}</dd></div>
</dl>
<h2>ปัญหาที่พบ</h2>
${sorted.map(b => { const p = problems.get(b)!; return `<details><summary><b class="${b.severity}">${b.severity}</b>${esc(b.title)} <span>· ${p.pages.length} หน้า${b.known ? ' · รู้อยู่แล้ว' : ''}</span></summary><div class="body">
<h3>ทำซ้ำ</h3><ol>${b.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
<h3>ควรเป็น</h3>${esc(b.expected)}
<h3>ที่เจอ</h3><pre>${esc([p.message, p.detail].filter(Boolean).join('\n\n'))}</pre>
<h3>หน้าที่พบ (${p.pages.length})</h3>${list(p.pages.slice(0, 5))}${p.pages.length > 5 ? `<details><summary>อีก ${p.pages.length - 5} หน้า</summary><div class="body">${list(p.pages.slice(5))}</div></details>` : ''}
${shot(b)}<p class="muted">${b.id} · ไฟล์เต็ม: <a href="../bugs/${b.id}.md">bug report</a></p></div></details>`; }).join('\n') || '<p class="ok">ไม่พบปัญหาในสิ่งที่ตรวจ</p>'}
<h2>สิ่งที่รอบนี้ยังไม่ได้ตรวจ</h2>
<ul>${gaps.map(g => `<li>${esc(g)}</li>`).join('')}</ul>
<h2>หน้าที่เปิด</h2>
<details><summary>${r.pages.length} หน้า</summary><div class="body scroll"><table><thead><tr><th scope="col">หน้า</th><th scope="col">ปัญหา</th><th scope="col">หมายเหตุ</th></tr></thead><tbody>${r.info.map(i => `<tr><td>${link(i.url)}<br><span class="muted">${esc(i.title)}</span></td><td>${i.problems || '-'}</td><td>${esc(i.note ?? '')}</td></tr>`).join('')}</tbody></table></div></details>
${r.failed.length ? `<details><summary>เปิดไม่สำเร็จ ${r.failed.length} หน้า</summary><div class="body"><ul>${r.failed.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div></details>` : ''}
${r.pending.length ? `<details><summary>พบแล้วแต่ยังไม่ได้เปิด ${r.pending.length} หน้า</summary><div class="body">${list(r.pending.slice(0, 300))}</div></details>` : ''}
${r.skipped.length ? `<p class="muted">ลิงก์และปุ่มต้องห้ามที่ไม่แตะ: ${esc(r.skipped.join(', '))}</p>` : ''}
</main></body></html>
`;
}
