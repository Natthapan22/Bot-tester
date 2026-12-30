import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { loadSite } from './src/config.ts';

const site = await loadSite();
// ชุดที่ผลไม่ขึ้นกับเบราว์เซอร์ รันบน chromium ตัวเดียว ไม่ยิงเว็บซ้ำ 5 รอบ
const chromiumOnly = /@(api|links|perf|security)\b/;

// macOS บางเครื่อง Firefox สร้างโฟลเดอร์ใน ~/Library ไม่ได้ ("Could not find profile folder") จึงให้ใช้ home ชั่วคราว
const firefoxHome = join(tmpdir(), 'bot-tester-firefox');
if (process.platform === 'darwin') mkdirSync(firefoxHome, { recursive: true });
const firefoxLaunch = process.platform === 'darwin' ? { env: { ...process.env, CFFIXED_USER_HOME: firefoxHome } as Record<string, string> } : {};

export default defineConfig({
  testDir: 'tests',
  testMatch: ['common/**/*.spec.ts', `${site.name}/**/*.spec.ts`],
  outputDir: `test-results/${site.name}`,
  snapshotPathTemplate: `snapshots/${site.name}/{projectName}-{platform}/{arg}{ext}`,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 2,
  retries: 1, // พังแล้วผ่านรอบสอง = flaky ขึ้นในรายงาน
  timeout: 45_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  metadata: { tag: process.env.BOT_TAG ?? '@regression' },
  reporter: [
    ['list'],
    ['html', { outputFolder: `playwright-report/${site.name}`, open: 'never' }],
    ['json', { outputFile: `reports/${site.name}/results.json` }],
  ],
  use: {
    baseURL: site.baseURL,
    testIdAttribute: site.testIdAttribute ?? 'data-testid',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], launchOptions: firefoxLaunch }, grepInvert: chromiumOnly },
    { name: 'webkit', use: devices['Desktop Safari'], grepInvert: chromiumOnly },
    { name: 'iphone-13', use: devices['iPhone 13'], grepInvert: chromiumOnly },
    { name: 'pixel-7', use: devices['Pixel 7'], grepInvert: chromiumOnly },
  ],
});
