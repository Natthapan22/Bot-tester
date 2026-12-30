import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUGS_DIR, type Bug } from './bugs.ts';

const LABEL = 'bot-tester';
/** กันเปิด issue ถล่ม repo ถ้าเว็บล่มทั้งเว็บ */
const MAX_NEW = 20;

/** เปิด issue ให้บั๊กที่ยังไม่เคยเปิด (ดูจาก ID ในชื่อ รวม issue ที่ปิดไปแล้ว) */
export async function createIssues(bugs: Bug[]) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_API_URL: api = 'https://api.github.com' } = process.env;
  if (!token || !repo) throw new Error('ต้องตั้ง GITHUB_TOKEN และ GITHUB_REPOSITORY ใน .env ก่อนส่งบั๊กเป็น GitHub Issue');
  const call = async (path: string, body?: object) => {
    const res = await fetch(`${api}/repos/${repo}/${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    });
    if (!res.ok) throw new Error(`GitHub ตอบ ${res.status} ที่ ${path.split('?')[0]}`);
    return res.json();
  };

  const existing = new Set<string>();
  for (let page = 1; ; page++) {
    const issues = await call(`issues?labels=${LABEL}&state=all&per_page=100&page=${page}`) as { title: string }[];
    for (const i of issues) { const id = /\bBUG-[A-Z0-9]+-[0-9a-f]{8}\b/.exec(i.title)?.[0]; if (id) existing.add(id); }
    if (issues.length < 100) break;
  }
  const fresh = bugs.filter(b => !b.known && !existing.has(b.id));
  for (const b of fresh.slice(0, MAX_NEW)) {
    const text = readFileSync(join(BUGS_DIR, `${b.id}.md`), 'utf8').split('\n## หลักฐาน')[0];
    await call('issues', { title: `[${b.id}] ${b.title}`.slice(0, 250), body: `${text}\n\nscreenshot และ trace อยู่ใน \`reports/bugs/${b.id}/\` หรือ artifact ของ CI`, labels: [LABEL, `severity:${b.severity.toLowerCase()}`] });
  }
  console.log(`GitHub Issue: เปิดใหม่ ${Math.min(fresh.length, MAX_NEW)} มีอยู่แล้ว ${bugs.filter(b => existing.has(b.id)).length}${fresh.length > MAX_NEW ? ` เกินเพดาน ไม่ได้เปิด ${fresh.length - MAX_NEW}` : ''}`);
}
