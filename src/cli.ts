import { parseArgs } from 'node:util';
import { loadSite, siteNames, type Site } from './config.ts';
import { k6 } from './k6.ts';
import { design } from './design.ts';
import { plan } from './plan.ts';
import { report } from './report.ts';
import { run, type RunOptions } from './run.ts';

type Options = RunOptions & { githubIssues?: boolean };
const COMMANDS: Record<string, { help: string; exec: (site: Site, o: Options) => number | Promise<number> }> = {
  plan: { help: 'สร้าง test plan, traceability และคำถามจาก requirements.md', exec: plan },
  design: { help: 'สร้าง test-cases.csv จาก requirements.md', exec: design },
  run: { help: 'รันเทสต์ เลือกชุดด้วย --tag (ค่าเริ่มต้น @regression)', exec: run },
  report: { help: 'สร้าง bug report จากผลรันล่าสุด', exec: report },
  k6: { help: 'ยิงโหลดเบาๆ ด้วย k6 (เฉพาะเว็บของตัวเอง)', exec: k6 },
};

const usage = () => `ใช้: npx bot-tester <คำสั่ง> --site <ชื่อเว็บ>

คำสั่ง:
${Object.entries(COMMANDS).map(([k, c]) => `  ${k.padEnd(8)} ${c.help}`).join('\n')}

ตัวเลือก:
  --site <ชื่อ>         เว็บใน sites/ (${siteNames().join(', ')})
  --tag <@tag>          @smoke @e2e @regression @api @visual @a11y @perf @security @links
  --project <ชื่อ>      chromium firefox webkit iphone-13 pixel-7 (ใส่ซ้ำได้)
  --headed              เปิดหน้าต่างเบราว์เซอร์ให้เห็น
  --update-snapshots    ใช้ภาพรอบนี้เป็น baseline ใหม่ของ @visual`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      site: { type: 'string' }, tag: { type: 'string' }, project: { type: 'string', multiple: true },
      headed: { type: 'boolean' }, 'update-snapshots': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const command = COMMANDS[positionals[0] ?? ''];
  if (values.help || !command) {
    console.log(usage());
    process.exitCode = values.help ? 0 : 1;
  } else {
    process.exitCode = await command.exec(await loadSite(values.site ?? ''), {
      tag: values.tag, project: values.project, headed: values.headed, updateSnapshots: values['update-snapshots'],
    });
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
