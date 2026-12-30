# Changelog

## 1.5.1

- กล่องบันทึกใน UI กว้างและสูงเต็มจอ ลิงก์ผลย้ายไปอยู่เหนือกล่อง

## 1.5.0

- `scan` สแกนทั้งเว็บจาก URL เดียว ไล่ทุกลิงก์และ sitemap รวมบั๊กซ้ำ และบอกว่าครบหรือยัง
- เพิ่มการตรวจ: รูปเสีย ลิงก์เสีย การเข้าถึง โหลดช้า เนื้อหากระตุก ในทุกหน้า
- `explore` บอกรายชื่อทุกหน้าที่เจอปัญหาเดียวกัน และแยกปัญหาจากบริการภายนอกเป็น Low

## 1.4.0

- ปุ่ม "ลบเว็บนี้" ใน UI การตั้งค่าและเทสต์ย้ายไป `.removed/` กู้คืนได้
- แก้ `site.config.ts` แล้วโหลดหน้า UI ใหม่ได้เลย ไม่ต้องปิด `bot`

## 1.3.0

- ปุ่ม "+ เพิ่มเว็บ" ใน UI เพิ่มเว็บจาก URL แล้วรันได้ทันที
- เทสต์ `http://localhost:<พอร์ต>` จากใน Docker ได้ตรงๆ รวม API พอร์ตอื่น (`localPorts`)
- แก้: รอบที่เริ่มรันไม่ได้ เคยถูกสรุปด้วยผลของรอบก่อน

## 1.2.0

- `bot` รันใน Docker: เปิด Docker, เตรียม image และเปิดหน้า UI ให้เอง กด Ctrl+C หรือปิด terminal แล้ว container หยุดและถูกลบ
- `run --pick` ใน Docker เปิดเป็นหน้าเว็บ
- `npx bot-tester` ยังรันบนเครื่องตรงๆ เหมือนเดิม

## 1.1.1

- คำสั่งสั้น `bot` ใช้แทน `bot-tester` ได้ทุกที่

## 1.1.0

- `bot-tester` เปิดหน้า UI ในเครื่องให้เลือกเว็บ ชุดเทสต์ และเบราว์เซอร์ ดูบันทึกสด หยุดได้ และเปิดรายงานต่อได้เลย
- `npm run setup` ติดตั้งเบราว์เซอร์ สร้าง `.env` และเพิ่มคำสั่ง `bot-tester` ให้ใช้ได้จากทุกโฟลเดอร์
- `run --pick` เลือกทีละเทสต์ผ่านหน้าต่าง Playwright

## 1.0.0

### เฟส 1: โครงโปรเจกต์
- CLI `npx bot-tester run --site <เว็บ> --tag <@tag>` รันบน Chrome, Firefox, WebKit, iPhone 13, Pixel 7
- allowlist, หน่วง 1 วินาทีระหว่างหน้า (นับรวมทุก worker), เก็บ screenshot/video/trace เมื่อพัง
- ชุด `@smoke` ของ Sauce Demo
- เช็กความลับอัตโนมัติก่อน commit

### เฟส 2: E2E, API และ bug report
- `@e2e` แบบ data-driven ของ Sauce Demo และ Knowledge Hub ข้อมูลปลอมจาก faker แบบทำซ้ำได้
- `@api`: status, JSON schema (zod), ไม่มี token, ข้อมูลผิด, error ไม่เผย stack trace
- `report` สร้าง bug report พร้อม screenshot, video, trace และปิดค่าความลับ
- `knownIssues`: บั๊กที่รู้อยู่แล้วยังขึ้นรายงาน แต่ไม่ทำให้ CI แดง
- `npm test` ทดสอบตัวบอทกับเว็บจำลองที่ฝังบั๊กไว้

### เฟส 3: วางแผนและออกแบบ
- `plan` สร้าง `docs/<เว็บ>/test-plan.md`: ขอบเขต ความเสี่ยง เกณฑ์ traceability และคำถามถึงเจ้าของ requirement
- `design` สร้าง `docs/<เว็บ>/test-cases.csv` ด้วย Equivalence Partitioning, Boundary Value, Decision Table, State Transition
- ID ของ test case คงที่ แม้แทรก requirement ใหม่ และเก็บเคสที่คนเขียนเองไว้

### เฟส 4: Visual, Accessibility, Performance, Security, Links
- `@visual` เทียบภาพกับรอบก่อน รอบแรกเก็บ baseline และขึ้นเป็น "ข้าม"
- `@a11y` ด้วย axe-core ตาม WCAG 2 A/AA
- `@perf` วัด TTFB, load, LCP, INP, CLS ค่ากลางจาก 3 รอบ และ `bot-tester k6` โหลดเบาๆ (ใช้ Docker ถ้าไม่มี k6)
- `@security` XSS ผ่านช่องกรอกและ URL, หน้าต้องล็อกอิน, security header, cookie flags
- `@links` ไล่ลิงก์และรูปทั้งในและนอกเว็บ
- `@perf` `@security` และ k6 รันได้เฉพาะเว็บที่ตั้ง `owned: true`

### เฟส 5: สำรวจ สรุปผล แจ้งเตือน และ CI
- `explore` เดินเว็บเอง จับ script/console error, 4xx/5xx, หน้าขาว, ล้นจอมือถือ และไม่กดปุ่มต้องห้าม
- `report` เพิ่มสรุป HTML: % ผ่าน เทียบรอบก่อน flaky ความครอบคลุม requirement
- แจ้งเตือน Discord/Telegram และเปิด GitHub Issue แบบไม่ซ้ำ (ปิดไว้เป็นค่าเริ่มต้น)
- `all` ทำทุกขั้นตามลำดับ
- GitHub Actions: `@smoke` ทุก push, `all` ทุกเช้า, กดรันเองได้
- `@links` ไม่เปิดลิงก์ลบหรือจ่ายเงิน
- `reuseResponses` ไม่โหลดไฟล์ static ซ้ำทุกเทสต์ และหยุดทันทีเมื่อเว็บตอบ 429
- README ฉบับเต็มภาษาไทย
