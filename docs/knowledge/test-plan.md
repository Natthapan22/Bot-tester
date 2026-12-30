# Test Plan: knowledge

> สร้างโดย `npx bot-tester plan --site knowledge` จาก `sites/knowledge/requirements.md` ห้ามแก้ไฟล์นี้ตรงๆ เพราะจะถูกเขียนทับ

- เว็บ: https://natthapan22.github.io/knowledge/
- requirement 13 ข้อ, test case 42 เคส, มีเทสต์อัตโนมัติ 42 เคส

## 1. ขอบเขต

### เทสต์
- หน้าแรก ค้นหา หมวดหมู่ บทเรียน ควิซ แฟลชการ์ด ธีม

### ไม่เทสต์
- ความถูกต้องของเนื้อหาบทเรียน
- การลากหมุนกลุ่มดาว 3 มิติ

## 2. วิธีเทสต์
- ฟังก์ชัน: `@smoke` `@e2e` บน Chrome, Firefox, WebKit, iPhone 13, Pixel 7
- ชุดกลางจาก `site.config.ts`: `@smoke` `@a11y` `@perf` `@visual` `@api` `@security` `@links`
- ออกแบบเคสด้วย Equivalence Partitioning, Boundary Value, Decision Table, State Transition
- ข้อมูลทดสอบเป็นข้อมูลปลอมทั้งหมด

## 3. ความเสี่ยง
- ปัญหาที่รู้อยู่แล้ว TC-KH-SECURITY-HEADER-X-CONTENT-TYPE-OPTIONS: GitHub Pages ตั้ง response header เองไม่ได้
- ปัญหาที่รู้อยู่แล้ว TC-KH-SECURITY-HEADER-X-FRAME-OPTIONS: GitHub Pages ตั้ง response header เองไม่ได้
- เทสต์ผ่านอินเทอร์เน็ตจริง ผลด้านเวลาอาจแกว่งตามเครือข่าย

## 4. เกณฑ์เริ่มเทสต์
- เว็บเปิดได้ และ hostname อยู่ใน allowlist
- ตั้งค่า `.env` ครบ
- คำถามระดับ "ขัดกัน" ในหัวข้อ 7 ได้คำตอบแล้ว
- `@smoke` ผ่านก่อนเริ่มชุดอื่น

## 5. เกณฑ์ผ่าน
- `@smoke` ผ่าน 100% ภายใน 2 นาที
- ไม่มีบั๊กใหม่ระดับ Critical หรือ High (ไม่นับที่อยู่ใน `knownIssues`)
- requirement ระดับ Critical มีเทสต์อัตโนมัติครบ
- เทสต์ที่พังทุกตัวมี bug report

## 6. Requirement Traceability Matrix

| Requirement | ชื่อ | ความสำคัญ | Test case | มีเทสต์อัตโนมัติ | สถานะ |
| --- | --- | --- | ---: | ---: | --- |
| REQ-KH-01 | คลังบทเรียนครบ | Critical | 2 | 2 | ครบ |
| REQ-KH-02 | ค้นหาและหมวดหมู่ | High | 5 | 5 | ครบ |
| REQ-KH-03 | อ่านบทเรียน | Critical | 4 | 4 | ครบ |
| REQ-KH-04 | ควิซท้ายบท ผ่านที่ 60% ขึ้นไป | High | 5 | 5 | ครบ |
| REQ-KH-05 | ธีมสว่างและมืด | Low | 3 | 3 | ครบ |
| REQ-KH-06 | แฟลชการ์ด | Medium | 3 | 3 | ครบ |
| REQ-KH-07 | หน้าหลักพร้อมใช้งาน | Critical | 3 | 3 | ครบ |
| REQ-KH-08 | ข้อมูลบทเรียนมีโครงสร้างถูกต้อง | High | 3 | 3 | ครบ |
| REQ-KH-09 | ใช้งานได้ด้วยเทคโนโลยีช่วยเหลือ (WCAG 2 A/AA) | Medium | 2 | 2 | ครบ |
| REQ-KH-10 | หน้าตาไม่เปลี่ยนโดยไม่ตั้งใจ | Low | 1 | 1 | ครบ |
| REQ-KH-11 | โหลดภายในเกณฑ์ Core Web Vitals | Medium | 2 | 2 | ครบ |
| REQ-KH-12 | ความปลอดภัยพื้นฐานตาม OWASP | High | 8 | 8 | ครบ |
| REQ-KH-13 | ลิงก์และรูปไม่เสีย | Medium | 1 | 1 | ครบ |

### เคสที่ยังไม่มีเทสต์อัตโนมัติ
- ไม่มี

## 7. คำถามถึงเจ้าของ requirement

ตรวจด้วยกฎตายตัว (คำที่วัดไม่ได้, กรณีที่ไม่ได้ระบุผล, ค่าที่ขัดกัน) ความหมายที่ขัดกันแบบภาษาคนยังต้องให้คนอ่าน

| Requirement | ลักษณะ | คำถาม |
| --- | --- | --- |
| REQ-KH-03 | คำถาม | เปิดลิงก์บทเรียนที่ไม่มีอยู่ ควรแจ้งว่าไม่พบหรือไม่ ตอนนี้เว็บแสดงหน้าแรกโดยไม่บอกอะไร |
