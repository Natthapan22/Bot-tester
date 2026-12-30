# Changelog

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
