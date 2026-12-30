# tests/

- `common/`: ชุดกลาง `@smoke` `@api` `@visual` `@a11y` `@perf` `@security` `@links` สร้างเทสต์จาก `site.config.ts` เพิ่มเว็บใหม่ไม่ต้องแก้ที่นี่
- `<เว็บ>/`: เทสต์เฉพาะเว็บ ชื่อโฟลเดอร์ต้องตรงกับ `sites/<เว็บ>/`

กติกา:

1. import `test` และ `expect` จาก `src/fixtures.ts` เท่านั้น (มี allowlist และการหน่วงเวลา)
2. ชื่อเทสต์ขึ้นต้นด้วย ID จาก `docs/<เว็บ>/test-cases.csv`
3. ใส่ tag อย่างน้อยหนึ่งตัว
4. หา element ผ่าน Page Object ด้วย `getByRole`, `getByText` หรือ test id
5. ห่อขั้นตอนด้วย `test.step` ข้อความนี้ไปอยู่ใน bug report

ตัวอย่างเต็มอยู่ใน [README หลัก หัวข้อ 6](../README.md#6-วิธีเขียนเทสต์ใหม่)
