# Bot-tester

บอท QA ครบวงจรด้วย TypeScript + Playwright Test (กำลังพัฒนา คู่มือฉบับเต็มมาในเฟส 5)

```sh
npm install
npx playwright install
cp .env.example .env      # แล้วกรอก SAUCE_PASSWORD (ดูได้ที่หน้าแรกของ saucedemo.com)
npx bot-tester run --site saucedemo --tag @smoke
```
