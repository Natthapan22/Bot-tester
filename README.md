# Bot-tester

[![QA](https://github.com/Natthapan22/Bot-tester/actions/workflows/qa.yml/badge.svg)](https://github.com/Natthapan22/Bot-tester/actions/workflows/qa.yml)

บอท QA ตัวเดียวที่ทำงานแทน 5 ตำแหน่ง สร้างด้วย TypeScript + Playwright Test สั่งผ่าน CLI เดียว

> **ใช้กับเว็บที่คุณเป็นเจ้าของหรือได้รับอนุญาตเท่านั้น** อ่าน [ข้อควรระวัง](#11-ข้อควรระวัง) ก่อนใช้กับเว็บที่ทำงาน

## คำสั่งที่ใช้บ่อย

**ติดตั้งลงเครื่อง** (ครั้งเดียวต่อเครื่อง ต้องมี [Docker Desktop](https://www.docker.com/products/docker-desktop/), Node.js 22+ และ Git)

```sh
git clone https://github.com/Natthapan22/Bot-tester.git
cd Bot-tester
npm install
npm run setup
```

แล้วกรอกรหัสผ่านที่ต้องใช้ในไฟล์ `.env` ([รายละเอียด](#3-เริ่มใช้ใน-5-นาที))

**สแกนหาบั๊กทั้งเว็บจาก URL เดียว:** เปิด UI > **+ เพิ่มเว็บ** > วาง URL > **เริ่ม** ([รายละเอียด](#สแกนทั้งเว็บจาก-url-เดียว))

**เปิดหน้า UI** (พิมพ์จากโฟลเดอร์ไหนก็ได้)

```sh
bot
```

`bot` เปิด Docker และ container ให้เอง แล้วเปิดหน้าเว็บ กด **Ctrl+C** เมื่อเลิกใช้ container จะหยุดและถูกลบเอง (Docker Desktop ยังเปิดอยู่)

## 1. บอทนี้คืออะไร

```sh
npx bot-tester <คำสั่ง> --site <ชื่อเว็บ>
```

| ตำแหน่ง | คำสั่ง | ทำอะไร | ได้อะไร |
| --- | --- | --- | --- |
| QA Engineer | `plan` | อ่าน requirement วางแผน หาจุดที่ไม่ชัดหรือขัดกัน | `docs/<เว็บ>/test-plan.md` |
| Software Test Engineer | `design` | ออกแบบ test case และข้อมูลปลอม | `docs/<เว็บ>/test-cases.csv` |
| Automation Test Engineer | `run` | รันเทสต์บน Chrome, Firefox, WebKit, iPhone 13, Pixel 7 | `playwright-report/<เว็บ>/` |
| Software Tester | `explore` | เดินเว็บเอง กดปุ่ม กรอกฟอร์ม จับ error | `reports/<เว็บ>/explore.json` |
| QA Tester | `report` | เขียน bug report สรุปผล แจ้งทีม | `reports/bugs/`, `reports/<เว็บ>/summary.html` |

`plan` และ `design` ทำงานด้วยกฎตายตัว ไม่ได้ใช้ AI ผลจึงเหมือนเดิมทุกครั้งและไม่ส่ง requirement ออกไปไหน แต่จับได้เฉพาะปัญหาที่มีรูปแบบชัด (คำที่วัดไม่ได้, กรณีที่ไม่ระบุผล, ค่าที่ขัดกัน) ความหมายที่ขัดกันแบบภาษาคนยังต้องให้คนอ่าน

## 2. สิ่งที่ต้องมีก่อน

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) พื้นที่ว่างราว 5 GB
- [Node.js](https://nodejs.org/) 22 ขึ้นไป (`node -v`)
- [Git](https://git-scm.com/)

เครื่องที่ใช้ Docker ไม่ได้ ดู [รันแบบไม่ใช้ Docker](#รันแบบไม่ใช้-docker)

## 3. เริ่มใช้ใน 5 นาที

```sh
git clone https://github.com/Natthapan22/Bot-tester.git
cd Bot-tester
npm install
npm run setup
```

`npm run setup` สร้าง `.env` จาก `.env.example` เพิ่มคำสั่ง `bot` ให้ใช้ได้จากทุกโฟลเดอร์ และเตรียม Docker image (ครั้งแรกโหลดหลาย GB) รันซ้ำได้ ไม่ทับ `.env` เดิม

เปิด `.env` แล้วกรอก `SAUCE_PASSWORD` ใช้รหัสที่แสดงอยู่บนหน้าแรกของ [saucedemo.com](https://www.saucedemo.com/) ใต้หัวข้อ "Password for all users" (เป็นเว็บฝึก รหัสเปิดเผยอยู่แล้ว แต่ repo นี้ไม่เก็บรหัสผ่านใดๆ) แล้วเลือกใช้แบบไหนก็ได้:

**แบบ UI** พิมพ์คำเดียว หน้าเลือกเทสต์จะเปิดในเบราว์เซอร์ เลือกเว็บ ชุดเทสต์ เบราว์เซอร์ แล้วกดเริ่ม

```sh
bot
```

**แบบคำสั่ง**

```sh
bot run --site saucedemo --tag @smoke
```

ควรเห็น `20 passed` ทั้งสองแบบรันใน Docker แก้ไฟล์ใน `sites/` หรือ `tests/` แล้วรันใหม่ได้เลย ไม่ต้อง build ซ้ำ

ถ้า setup เพิ่มคำสั่งกลางไม่ได้ (เครื่องที่ทำงานมักไม่ให้สิทธิ์) เปิด UI ด้วย `npm run ui` ในโฟลเดอร์นี้แทน

### รันแบบไม่ใช้ Docker

`npx bot-tester` ในโฟลเดอร์นี้รับคำสั่งเดียวกับ `bot` ทุกอย่าง แต่รันบนเครื่องตรงๆ (CI ใช้แบบนี้) ต้องติดตั้งเบราว์เซอร์เองก่อนครั้งแรก:

```sh
npx playwright install      # Linux เพิ่ม --with-deps
npx bot-tester run --site saucedemo --tag @smoke --headed
```

### ย้ายเครื่องหรืออัปเดต

- **เครื่องใหม่:** ทำ 4 บรรทัดด้านบนซ้ำ แล้วกรอก `.env` ใหม่ (ส่งต่อผ่าน password manager ไม่ใช่แชตหรือ git)
- **อัปเดต:** `git pull && npm install && npm run setup`
- **อย่าลบหรือย้ายโฟลเดอร์นี้** คำสั่ง `bot` ชี้มาที่นี่ ถ้าย้ายให้รัน `npm run setup` ใหม่
- ผลรันเก่าและ baseline ของ `@visual` อยู่ในเครื่องเดิม ถ้าอยากได้ประวัติให้คัดลอก `reports/` ไปด้วย ส่วน baseline ให้เก็บใหม่ในเครื่องใหม่ (baseline ของ Docker กับของแบบไม่ใช้ Docker แยกกัน เพราะฟอนต์ต่างกัน)
- **ถอนการติดตั้ง:** `npm uninstall -g bot-tester`, `docker rmi $(docker images -q bot-tester)` แล้วลบโฟลเดอร์

## 4. คำสั่งทั้งหมด

| คำสั่ง | ตัวอย่าง | ผลที่ได้ |
| --- | --- | --- |
| (ไม่ใส่) | `bot` | หน้า UI ให้เลือกเทสต์ ปิดด้วย Ctrl+C |
| `scan` | `bot scan --site myapp --pages 300` | ไล่ทุกหน้าของเว็บ รวมบั๊กไว้ใน `reports/<เว็บ>/scan.html` |
| `plan` | `npx bot-tester plan --site saucedemo` | test plan, traceability matrix, คำถามถึงเจ้าของ requirement |
| `design` | `npx bot-tester design --site saucedemo` | CSV เปิดใน Excel/Google Sheets ได้ |
| `run` | `npx bot-tester run --site saucedemo --tag @e2e` | ผลเทสต์ พร้อม screenshot, video, trace ของตัวที่พัง |
| `explore` | `npx bot-tester explore --site knowledge` | รายการ error, หน้าขาว, หน้าล้นจอมือถือ |
| `report` | `npx bot-tester report --site saucedemo` | bug report + summary จากผล `run` และ `explore` ล่าสุด |
| `all` | `npx bot-tester all --site saucedemo` | ทำทุกขั้นตามลำดับ |
| `k6` | `npx bot-tester k6 --site knowledge` | โหลดเบา 2 ผู้ใช้ 30 วินาที (เฉพาะเว็บของตัวเอง) |

ตัวเลือก:

| ตัวเลือก | ความหมาย |
| --- | --- |
| `--tag <@tag>` | เลือกชุดเทสต์ ไม่ใส่ = `@regression` (ทุกชุด) |
| `--project <ชื่อ>` | `chromium` `firefox` `webkit` `iphone-13` `pixel-7` ใส่ซ้ำได้ |
| `--headed` | เปิดหน้าต่างเบราว์เซอร์ให้เห็น (เฉพาะ `npx bot-tester` เพราะใน Docker ไม่มีหน้าจอ) |
| `--pages <จำนวน>` | จำนวนหน้าสูงสุดของ `scan` (ค่าเริ่มต้น 100 สูงสุด 2000) |
| `--interact` | ให้ `scan` กดปุ่มและส่งฟอร์มด้วย ใช้กับเว็บทดสอบเท่านั้น |
| `--pick` | ใช้กับ `run` เปิดหน้าของ Playwright ให้ติ๊กทีละเทสต์ (ไม่บันทึกลงรายงาน) |
| `--update-snapshots` | ใช้ภาพรอบนี้เป็น baseline ใหม่ของ `@visual` |
| `--github-issues` | เปิด GitHub Issue ให้บั๊กใหม่ |

ชุดเทสต์:

| tag | ตรวจอะไร | รันบน |
| --- | --- | --- |
| `@smoke` | หน้าหลักโหลดได้ ล็อกอินได้ ฟีเจอร์หลักไม่พัง (ตัดที่ 2 นาที) | ทุกเบราว์เซอร์ |
| `@e2e` | flow ผู้ใช้จริงแบบ data-driven | ทุกเบราว์เซอร์ |
| `@a11y` | WCAG 2 A/AA ด้วย axe | ทุกเบราว์เซอร์ |
| `@visual` | เทียบภาพกับรอบก่อน รอบแรกเก็บ baseline และขึ้นว่า "ข้าม" | ทุกเบราว์เซอร์ |
| `@api` | status, JSON schema, ไม่มี token, ข้อมูลผิด, error | chromium |
| `@links` | ลิงก์และรูปเสีย | chromium |
| `@perf` | TTFB, load, LCP, INP, CLS ค่ากลาง 3 รอบ (เฉพาะเว็บของตัวเอง) | chromium |
| `@security` | XSS, หน้าต้องล็อกอิน, header, cookie (เฉพาะเว็บของตัวเอง) | chromium |
| `@regression` | ทุกชุดรวมกัน | |

**exit code:** `0` = ไม่มีปัญหาใหม่, `1` = มีเทสต์พังหรือบั๊กที่ไม่ได้อยู่ใน `knownIssues`

### สแกนทั้งเว็บจาก URL เดียว

บอทเริ่มจากหน้าเดียว แล้วตามทุกลิงก์และ `sitemap.xml` จนครบทุกหน้าที่หาเจอ แต่ละหน้าตรวจ:

- หน้าขาว สคริปต์พัง error ใน console และ request ที่ตอบ 4xx/5xx
- ลิงก์เสีย (รวมไฟล์และเว็บนอก) และรูปเสีย
- ล้นจอมือถือ โหลดช้าเกิน 5 วินาที เนื้อหากระตุกตอนโหลด
- การเข้าถึงตาม WCAG 2 A/AA

บั๊กเดียวกันที่เจอหลายหน้ารวมเป็นรายการเดียว พร้อมรายชื่อหน้า รายงานบอกเสมอว่าเปิดครบหรือเหลืออีกกี่หน้า และอะไรที่ยังไม่ได้ตรวจ กดหยุดกลางทางก็ได้ผลเท่าที่สแกนไปแล้ว

- **ค่าเริ่มต้นแค่เปิดดู** ไม่กดปุ่ม ไม่ส่งฟอร์ม และไม่เปิดลิงก์ที่มีผล (ลบ จ่ายเงิน หยิบใส่ตะกร้า ออกจากระบบ)
- **เปิด "กดปุ่มและส่งฟอร์มด้วย"** เจอมากขึ้น แต่ส่งข้อมูลจริง ใช้กับเว็บทดสอบเท่านั้น และช้ากว่าเพราะทำทีละหน้า
- **หน้าหลังล็อกอิน** ต้องตั้ง `users` และ `login` ใน `site.config.ts` ก่อน
- **หาไม่ได้:** ความถูกต้องของงาน เช่น ยอดรวมผิด ส่วนลดคิดผิด ข้อความสะกดผิด บอทไม่รู้ว่าค่าที่ถูกคืออะไร ต้องเขียน `@e2e`
- ขอบเขตคือทุกหน้าที่ URL ขึ้นต้นด้วย `baseURL` ไม่รวม subdomain อื่น

### เว็บที่มีให้แล้ว

- `saucedemo`: เว็บฝึก ผู้ใช้ `problem_user` มีบั๊กจงใจ 4 ตัว จึงมีเทสต์พัง 4 เคสต่อเบราว์เซอร์เสมอ ตั้งเป็น `knownIssues` ไว้แล้ว
- `knowledge`: [Diamante Knowledge Hub](https://natthapan22.github.io/knowledge/)

## 5. เอาไปใช้กับโปรเจกต์ใหม่ที่ทำงาน

### วิธีเร็ว: เพิ่มจาก URL ใน UI

1. พิมพ์ `bot` แล้วกด **+ เพิ่มเว็บ** ใต้ช่องเลือกเว็บ
2. วาง URL เช่น `https://myapp.com` หรือเว็บที่กำลังรันในเครื่อง `http://localhost:3000` (เทสต์ก่อน deploy ได้)
3. ยืนยันว่าได้รับอนุญาต กด **เพิ่ม** แล้วกด **เริ่ม**

เลือกเป็น **สแกนทั้งเว็บ** ให้อัตโนมัติ นอกจากนี้ยังได้ชุด smoke, a11y, visual และ links ทันที ถ้าติ๊กว่าเป็นเว็บของตัวเองจะได้ความเร็วและความปลอดภัยด้วย บอทสร้างไฟล์ไว้ที่ `sites/<ชื่อ>/` แก้เพิ่มเองได้

**ลบเว็บที่ไม่เทสต์แล้ว:** เลือกเว็บนั้นแล้วกด **ลบเว็บนี้** การตั้งค่าและเทสต์ย้ายไปที่ `.removed/<ชื่อ>-<เวลา>/` ถ้าอยากได้คืนให้ย้าย `sites`, `tests`, `docs` ข้างในกลับไปเป็น `sites/<ชื่อ>`, `tests/<ชื่อ>`, `docs/<ชื่อ>` ส่วนผลรันถูกลบถาวร

เว็บที่ต้องล็อกอินหรืออยากเทสต์ flow เฉพาะ ทำต่อตามขั้นตอนด้านล่าง

### วิธีเต็ม

> repo นี้เป็น public **ห้ามใส่ URL ภายใน ชื่อระบบ หรือ requirement ของบริษัท** ให้สร้างสำเนาเป็น private repo ก่อน

1. **ขออนุญาต** จากเจ้าของระบบ และใช้ staging ที่ข้อมูลเป็นข้อมูลปลอม
2. **สร้างโฟลเดอร์** `sites/myapp/`
3. **สร้าง `sites/myapp/site.config.ts`**

   ```ts
   import { defineSite } from '../../src/config.ts';
   import { LoginPage } from './pages/login.page.ts';

   export default defineSite({
     key: 'APP',                                // ใช้ใน ID เช่น TC-APP-01-01
     baseURL: 'https://staging.example.com/',
     allowlist: ['staging.example.com'],        // บอทแตะได้เฉพาะ hostname ในนี้
     owned: false,                              // true เมื่อได้รับอนุญาตให้รัน @perf @security และ k6
     users: { staff: { usernameEnv: 'APP_USER', passwordEnv: 'APP_PASSWORD' } },
     login: async (page, creds) => {
       const login = new LoginPage(page);
       await login.open();
       await login.login(creds);
       await page.getByRole('heading', { name: 'Dashboard' }).waitFor(); // ต้องรอจนล็อกอินเสร็จจริง
     },
     pages: [
       { key: 'login', path: 'login', ready: p => p.getByRole('button', { name: 'Login' }), smoke: true, a11y: true },
       { key: 'dashboard', path: 'dashboard', user: 'staff', ready: p => p.getByRole('heading', { name: 'Dashboard' }), smoke: true, visual: true },
     ],
     api: [
       { key: 'orders', title: 'รายการสั่งซื้อ', path: 'api/orders', status: 200, tokenEnv: 'APP_TOKEN' },
     ],
   });
   ```

   ตัวเลือกทั้งหมดพร้อมคำอธิบายอยู่ใน `SiteInput` ที่ [`src/config.ts`](src/config.ts) ดูตัวอย่างเต็มที่ [`sites/knowledge/site.config.ts`](sites/knowledge/site.config.ts)
4. **เพิ่มค่าใน `.env`** ตามชื่อที่ใช้ใน config (`APP_USER`, `APP_PASSWORD`, `APP_TOKEN`)
5. **เขียน `sites/myapp/requirements.md`** ตามรูปแบบใน [`sites/README.md`](sites/README.md)
6. **วางแผนก่อน:** `npx bot-tester plan --site myapp` แล้วเอาคำถามในหัวข้อ 7 ของ test plan ไปถามเจ้าของ requirement
7. **ออกแบบเคส:** `npx bot-tester design --site myapp` จะได้ ID ไว้ใช้ในเทสต์
8. **รัน smoke:** `npx bot-tester run --site myapp --tag @smoke` ชุดกลางใช้ได้ทันทีโดยยังไม่ต้องเขียนเทสต์
9. **เขียน `@e2e`** ใน `tests/myapp/` ตามหัวข้อถัดไป
10. ค่อยเปิด `explore` เมื่อแน่ใจว่าเป็น staging ที่ข้อมูลเสียได้

## 6. วิธีเขียนเทสต์ใหม่

**1) Page Object** `sites/myapp/pages/login.page.ts` เก็บวิธีหา element ไว้ที่เดียว หน้าเว็บเปลี่ยนก็แก้ที่นี่ที่เดียว

```ts
import type { Page } from '@playwright/test';
import type { Credentials } from '../../../src/config.ts';

export class LoginPage {
  constructor(private page: Page) {}
  get username() { return this.page.getByRole('textbox', { name: 'Username' }); }
  get password() { return this.page.getByRole('textbox', { name: 'Password' }); }
  get submit() { return this.page.getByRole('button', { name: 'Login' }); }
  get error() { return this.page.getByRole('alert'); }

  open() { return this.page.goto('login'); }
  async login(c: Credentials) {
    await this.username.fill(c.username);
    await this.password.fill(c.password);
    await this.submit.click();
  }
}
```

ใช้ `get` ไม่ใช้ `readonly x = this.page...` เพราะ field จะทำงานก่อนที่ `page` ถูกกำหนดค่า

**2) เทสต์** `tests/myapp/login.spec.ts` ขึ้นต้นชื่อด้วย ID จาก `test-cases.csv` เพื่อผูกกับ requirement

```ts
import { LoginPage } from '../../sites/myapp/pages/login.page.ts';
import { credentials } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts'; // ต้องใช้ตัวนี้ มี allowlist และการหน่วงเวลา

const cases = [
  { id: 'TC-APP-01-02', name: 'รหัสผ่านผิด', change: { password: 'wrong' }, error: 'Invalid credentials' },
  { id: 'TC-APP-01-03', name: 'ชื่อผู้ใช้ว่าง', change: { username: '' }, error: 'Username is required' },
];
for (const c of cases) {
  test(`${c.id} ล็อกอินไม่ได้: ${c.name}`, { tag: '@e2e' }, async ({ page, site }) => {
    const login = new LoginPage(page);
    await login.open();
    await test.step(`กรอกแบบ${c.name} แล้วกด Login`, () =>
      login.login({ ...credentials(site, 'staff'), ...c.change }));
    await expect(login.error).toContainText(c.error);
  });
}
```

- ข้อความใน `test.step` กลายเป็น "ขั้นตอนทำซ้ำ" ใน bug report เขียนให้คนอ่านรู้เรื่อง
- data-driven ใช้ `for` วนสร้างเทสต์ เป็นวิธีมาตรฐานของ Playwright แทน `test.each`
- ข้อมูลปลอม: `fakeBuyer(id)` และ `fakeField(ชื่อช่อง, id)` ใน `src/data.ts` ID เดิมได้ข้อมูลเดิมเสมอ ห้ามใช้ข้อมูลคนจริง
- ต้องล็อกอินก่อน: ใช้ fixture `loginAs('staff')`

**3) เช็กว่าผูกครบ:** รัน `plan` อีกครั้ง ถ้าอ้าง ID ที่ไม่มีจริงจะมีคำเตือน

**เจอบั๊กที่ยังไม่แก้เร็วๆ นี้:** ใส่ `knownIssues: { 'TC-APP-01-02': 'เหตุผลหรือเลข ticket' }` ใน config ยังขึ้นรายงานเหมือนเดิม แต่ไม่ทำให้ CI แดง ใช้ ID แบบ `BUG-...` จาก `explore` ได้ด้วย

## 7. ตัวแปรใน `.env`

| ตัวแปร | คืออะไร | จำเป็นไหม |
| --- | --- | --- |
| `SAUCE_PASSWORD` | รหัสผ่านผู้ใช้ทดสอบของ Sauce Demo | เฉพาะ `--site saucedemo` |
| `DISCORD_WEBHOOK_URL` | ที่ส่งสรุปเข้า Discord | ไม่ |
| `TELEGRAM_BOT_TOKEN` | token จาก @BotFather | ไม่ (ต้องคู่กับ `TELEGRAM_CHAT_ID`) |
| `TELEGRAM_CHAT_ID` | ห้องที่จะส่งสรุป | ไม่ |
| `GITHUB_ISSUES` | `true` = เปิด issue ทุกครั้งที่ `report` | ไม่ (ค่าเริ่มต้น `false`) |
| `GITHUB_TOKEN` | fine-grained token สิทธิ์ Issues: write เฉพาะ repo ปลายทาง | เมื่อส่ง issue |
| `GITHUB_REPOSITORY` | repo ปลายทาง เช่น `owner/name` | เมื่อส่ง issue |

ชื่อตัวแปรของเว็บใหม่ตั้งเองได้ ถ้าเป็นความลับให้มีคำว่า `PASSWORD`, `TOKEN`, `SECRET`, `WEBHOOK` หรือ `API_KEY` บอทจะปิดค่าเป็น `***` ใน bug report และ summary ให้

## 8. ดูผลที่ไหน

| อยากดู | เปิด |
| --- | --- |
| ภาพรวม % ผ่าน เทียบรอบก่อน flaky ความครอบคลุม | `reports/<เว็บ>/summary.html` |
| ผลทุกเทสต์ | `npx playwright show-report playwright-report/<เว็บ>` |
| bug report | `reports/bugs/BUG-*.md` |
| ย้อนดูทีละคลิกว่าพังตอนไหน | `npx playwright show-trace reports/bugs/<ID>/<ไฟล์>-trace.zip` |
| แผน เคส และ traceability | `docs/<เว็บ>/` |

- **รอบก่อน** หมายถึงรอบล่าสุดที่รันชุดและเบราว์เซอร์เดียวกัน
- **flaky** คือพังแล้วผ่านเมื่อรันซ้ำ
- ID ของบั๊กเดิมคงที่ทุกรอบ ใช้กันเปิด issue ซ้ำ รวมถึง issue ที่ปิดไปแล้ว

## 9. ตั้ง CI และ webhook

[`.github/workflows/qa.yml`](.github/workflows/qa.yml) ทำงานเมื่อ:

| เมื่อไร | ทำอะไร |
| --- | --- |
| ทุก push | เช็กความลับ, เทสต์ตัวบอท, `@smoke` ทุกเว็บบน chromium |
| ทุกวันประมาณ 06:00 น. เวลาไทย | `all` ทุกเว็บ ทุกเบราว์เซอร์ |
| กดเอง | Actions > QA > Run workflow เลือกเว็บ คำสั่ง และชุดได้ |

1. **Settings > Secrets and variables > Actions > New repository secret** เพิ่ม `SAUCE_PASSWORD` และตัวที่ต้องใช้แจ้งเตือน
2. เว็บใหม่ที่ใช้ตัวแปรอื่น เพิ่มบรรทัดใน `env:` ของ job `qa` ด้วย
3. **Discord:** Server Settings > Integrations > Webhooks > New Webhook > Copy URL
4. **Telegram:** คุยกับ @BotFather พิมพ์ `/newbot` เอา token แล้วส่งข้อความหาบอท เปิด `https://api.telegram.org/bot<TOKEN>/getUpdates` ดู `chat.id`

ผลอยู่ในแท็บ Summary ของแต่ละรอบ และ artifact `qa-<เว็บ>` (เก็บ 14 วัน) แจ้งเตือนส่งเฉพาะรอบเช้าและรอบที่กดเอง

> repo public: คนที่ล็อกอิน GitHub โหลด artifact ได้ และ **trace เก็บทุกอย่างที่พิมพ์ในหน้าเว็บ รวมถึงรหัสผ่าน** การปิดค่า `***` ไม่ครอบคลุมไฟล์ trace และวิดีโอ เว็บที่ทำงานต้องใช้ private repo

GitHub หยุดรอบเช้าเองถ้า repo public ไม่มีความเคลื่อนไหว 60 วัน เปิดใหม่ได้ในแท็บ Actions

## 10. ปัญหาที่เจอบ่อย

| อาการ | สาเหตุและวิธีแก้ |
| --- | --- |
| `เปิด http://localhost:... ไม่ได้` | เปิดเว็บในเครื่องก่อน และต้องเปิดแบบ IPv4 (Vite: `npm run dev -- --host 127.0.0.1`) ถ้าหน้าเว็บเรียก API อีกพอร์ต ใส่พอร์ตนั้นใน `localPorts` |
| `Docker ยังไม่พร้อม` | เปิด Docker Desktop เองรอจนขึ้นว่า running แล้วพิมพ์ `bot` ใหม่ |
| เบราว์เซอร์ใน Docker ปิดตัวเอง | หน่วยความจำไม่พอ เพิ่มใน Docker Desktop > Settings > Resources หรือรันทีละเบราว์เซอร์ |
| หา element ไม่เจอ | เปิด trace ดูหน้าจอตอนพัง แล้วใช้ `npx playwright codegen <url>` หา locator ใหม่ เลือก `getByRole` ก่อน แก้ใน Page Object |
| `strict mode violation` | locator เจอหลายตัว ระบุ `name` ให้ชัดขึ้น หรือ `.filter({ hasText })` |
| flaky | มักอ่านค่าก่อนหน้าโหลดเสร็จ ใช้ `await expect(locator)...` ที่รอเองแทน `allInnerTexts()` ทันที และอย่าใช้ `waitForTimeout` แก้ปัญหา |
| timeout | เว็บช้าหรือ `ready` ใน config ไม่ตรงกับหน้าจริง ลอง `--headed --project chromium` |
| CI พังแต่เครื่องผ่าน | ดู artifact ก่อน มักเป็น secret ที่ยังไม่ตั้ง, เครือข่ายช้ากว่า, เวลา UTC หรือฟอนต์ต่างกัน |
| `@visual` พังหลังแก้ดีไซน์ | ถ้าตั้งใจเปลี่ยน รันซ้ำด้วย `--update-snapshots` ส่วนที่เปลี่ยนทุกวันให้ใส่ใน `mask` |
| `@visual` ขึ้นว่าข้าม | รอบแรกของเครื่องนั้น ยังไม่มีภาพให้เทียบ รันอีกครั้ง |
| `เว็บตอบ 429` | บอทเรียกถี่เกินที่เว็บรับ ไม่ใช่บั๊กของเว็บ รอสักพัก แล้วตั้ง `reuseResponses` ใน config ให้ไฟล์ static ที่โหลดซ้ำทุกหน้า (ดูตัวอย่างใน `knowledge`) |
| `หยุด: ... ไม่อยู่ใน allowlist` | hostname ของ `baseURL` ต้องอยู่ใน `allowlist` แบบตรงตัว (`www.` นับเป็นคนละตัว) |
| `ยังไม่ได้ตั้งค่าใน .env` | คัดลอก `.env.example` แล้วกรอกตัวที่ขึ้นในข้อความ |
| `Executable doesn't exist` | รัน `npx playwright install` ใหม่หลังอัปเดต Playwright |
| commit ไม่ได้ "พบความลับ" | มีค่าจาก `.env` หรือ token ในไฟล์ เอาออกก่อน ห้ามข้ามด้วย `--no-verify` |

## 11. ข้อควรระวัง

- **ใช้กับเว็บที่ได้รับอนุญาตเท่านั้น** อย่าเพิ่ม hostname ของคนอื่นลง `allowlist`
- **ห้ามรัน `@perf` `@security` หรือ `k6` กับเว็บคนอื่น** บอทปิดไว้จนกว่าจะตั้ง `owned: true` ซึ่งเท่ากับคุณยืนยันว่ามีสิทธิ์
- **ห้ามรัน `explore` บน production ที่มีข้อมูลจริง** มันกดปุ่มและส่งฟอร์มจริง บอทข้ามปุ่มที่มีคำว่า ลบ, delete, ชำระเงิน, pay, ยืนยันคำสั่งซื้อ และคำใกล้เคียง แต่รู้จากคำเท่านั้น ปุ่มไอคอนที่ไม่มีชื่อหรือชื่อกำกวมอาจหลุดได้ เพิ่มคำใน `explore.forbidden`
- `@e2e` ส่งฟอร์มจริงเช่นกัน ใช้กับ staging
- `@security` เป็นการตรวจพื้นฐาน ผ่านแล้วไม่ได้แปลว่าปลอดภัย ไม่แทนการทำ penetration test
- บอทหน่วงอย่างน้อย 1 วินาทีต่อการเปิดหน้าหนึ่งครั้ง นับรวมทุก worker ในเครื่องเดียวกัน (ไม่รวมคลิกภายในหน้า และ k6)
- bug report, screenshot และ trace อาจมีข้อมูลของระบบ เช็กก่อนส่งต่อหรือเปิดเป็น issue ใน repo public

## 12. โครงสร้างโฟลเดอร์

```text
bin/bot.mjs               คำสั่ง bot: เปิด/ปิด Docker แล้วเรียก bot-tester ข้างใน
bin/bot-tester.mjs        ตัวเรียก CLI
Dockerfile                เบราว์เซอร์และ dependency (โค้ดเข้ามาตอนรัน)
src/                      โค้ดหลักของบอท
  cli.ts                  คำสั่งและตัวเลือก
  ui.ts ui.html           หน้า UI เปิดได้เฉพาะในเครื่องตัวเอง
  add-site.ts remove-site.ts   เพิ่มและลบเว็บจาก UI
  local.ts forward.mjs    ต่อ localhost เข้า Docker
  config.ts               รูปแบบ site.config.ts, allowlist, อ่าน .env
  fixtures.ts             test/expect ที่มี allowlist, หน่วงเวลา, loginAs
  suites.ts               ชุดเทสต์กลางที่สร้างจาก config
  plan.ts design.ts       วางแผน ออกแบบเคส traceability
  run.ts                  รันเทสต์
  explore.ts scan.ts      สำรวจ และสแกนทั้งเว็บ (page-checks.ts ตรวจรายหน้า, site-map.ts หาหน้า)
  report.ts bugs.ts summary.ts   รายงาน
  notify.ts issues.ts     Discord, Telegram, GitHub Issue
  throttle.ts polite.ts   หน่วงเวลา ใช้ไฟล์ซ้ำ หยุดเมื่อเจอ 429
  forbidden.ts            คำของปุ่มและลิงก์ที่ห้ามแตะ
sites/<เว็บ>/             config, requirements.md, pages/ (Page Object)
tests/common/             ชุดกลาง ใช้ได้ทุกเว็บ
tests/<เว็บ>/             เทสต์เฉพาะเว็บ
docs/<เว็บ>/              test plan และ test case ที่บอทสร้าง
perf/light.k6.js          สคริปต์โหลดเบา
selftest/                 เทสต์ของตัวบอท กับเว็บจำลองที่ฝังบั๊กไว้ (npm test)
scripts/setup.mjs         ติดตั้งลงเครื่อง (npm run setup)
scripts/check-secrets.mjs เช็กความลับก่อน commit
reports/ playwright-report/ test-results/ snapshots/   ผลรัน ไม่ขึ้น git
```

แก้โค้ดของบอทแล้วรัน `npm test` ทุกครั้ง

ประวัติการเปลี่ยนแปลง: [CHANGELOG.md](CHANGELOG.md) · สัญญาอนุญาต: [MIT](LICENSE)
