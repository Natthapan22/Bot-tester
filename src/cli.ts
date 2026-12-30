import { parseArgs } from 'node:util';
import { loadSite, siteNames, type Site } from './config.ts';
import { explore } from './explore.ts';
import { k6 } from './k6.ts';
import { design } from './design.ts';
import { connectLocal } from './local.ts';
import { plan } from './plan.ts';
import { report } from './report.ts';
import { scan } from './scan.ts';
import { run, type RunOptions } from './run.ts';
import { ui } from './ui.ts';

type Options = RunOptions & { githubIssues?: boolean; pages?: number; interact?: boolean };
const COMMANDS: Record<string, { help: string; exec: (site: Site, o: Options) => number | Promise<number> }> = {
  scan: { help: 'สแกนทั้งเว็บจาก URL เดียว ไล่ทุกหน้าหาบั๊ก', exec: scan },
  plan: { help: 'สร้าง test plan, traceability และคำถามจาก requirements.md', exec: plan },
  design: { help: 'สร้าง test-cases.csv จาก requirements.md', exec: design },
  run: { help: 'รันเทสต์ เลือกชุดด้วย --tag (ค่าเริ่มต้น @regression)', exec: run },
  explore: { help: 'เดินสำรวจเว็บเอง กดปุ่ม กรอกฟอร์ม แล้วจับ error', exec: explore },
  report: { help: 'สร้าง bug report และสรุป HTML จากผลล่าสุด', exec: report },
  all: { help: 'plan > design > run > explore > report', exec: all },
  k6: { help: 'ยิงโหลดเบาๆ ด้วย k6 (เฉพาะเว็บของตัวเอง)', exec: k6 },
};

/** ขั้นไหนพังก็ทำขั้นถัดไปต่อ เพื่อให้ได้รายงานเสมอ แล้วค่อยคืน exit code รวม */
async function all(site: Site, o: Options): Promise<number> {
  let code = 0;
  for (const name of ['plan', 'design', 'run', ...(site.explore ? ['explore'] : []), 'report']) {
    console.log(`\n=== ${name} ===`);
    try { code = Math.max(code, await COMMANDS[name].exec(site, o)); } catch (e) {
      console.error(e instanceof Error ? e.message : e);
      code = 1;
    }
  }
  return code;
}

const usage = () => `ใช้: bot                              เปิดหน้า UI ให้เลือกเทสต์
     bot <คำสั่ง> --site <ชื่อเว็บ>

คำสั่ง:
${Object.entries(COMMANDS).map(([k, c]) => `  ${k.padEnd(8)} ${c.help}`).join('\n')}

ตัวเลือก:
  --site <ชื่อ>         เว็บใน sites/ (${siteNames().join(', ')})
  --tag <@tag>          @smoke @e2e @regression @api @visual @a11y @perf @security @links
  --project <ชื่อ>      chromium firefox webkit iphone-13 pixel-7 (ใส่ซ้ำได้)
  --pages <จำนวน>       จำนวนหน้าสูงสุดของ scan (ค่าเริ่มต้น 100)
  --interact            ให้ scan กดปุ่มและส่งฟอร์มด้วย (เฉพาะเว็บทดสอบ)
  --headed              เปิดหน้าต่างเบราว์เซอร์ให้เห็น
  --pick                เปิดหน้าต่าง Playwright ให้เลือกทีละเทสต์ (ใช้กับ run)
  --update-snapshots    ใช้ภาพรอบนี้เป็น baseline ใหม่ของ @visual
  --github-issues       เปิด GitHub Issue ให้บั๊กใหม่ (ปิดไว้เป็นค่าเริ่มต้น)`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      site: { type: 'string' }, tag: { type: 'string' }, project: { type: 'string', multiple: true },
      headed: { type: 'boolean' }, pick: { type: 'boolean' }, pages: { type: 'string' }, interact: { type: 'boolean' }, 'update-snapshots': { type: 'boolean' }, 'github-issues': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const command = COMMANDS[positionals[0] ?? ''];
  if (!values.help && (!positionals.length || positionals[0] === 'ui')) process.exitCode = await ui();
  else if (values.help || !command) {
    console.log(usage());
    process.exitCode = values.help ? 0 : 1;
  } else {
    const site = await loadSite(values.site ?? '');
    if (['run', 'scan', 'explore', 'all'].includes(positionals[0])) await connectLocal(site);
    process.exitCode = await command.exec(site, {
      tag: values.tag, project: values.project, headed: values.headed, pick: values.pick, pages: values.pages === undefined ? undefined : Number(values.pages), interact: values.interact, updateSnapshots: values['update-snapshots'],
      githubIssues: values['github-issues'],
    });
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
