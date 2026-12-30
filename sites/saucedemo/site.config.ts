import { defineSite } from '../../src/config.ts';
import { InventoryPage } from './pages/inventory.page.ts';
import { LoginPage } from './pages/login.page.ts';

const user = (username: string) => ({ username, passwordEnv: 'SAUCE_PASSWORD' });

export default defineSite({
  key: 'SD',
  baseURL: 'https://www.saucedemo.com/',
  allowlist: ['www.saucedemo.com'],
  owned: false, // เว็บฝึกของ Sauce Labs ไม่ใช่ของเรา: ไม่รัน @perf @security
  testIdAttribute: 'data-test',

  users: {
    standard: user('standard_user'),
    locked: user('locked_out_user'),
    problem: user('problem_user'),
  },
  async login(page, creds) {
    const login = new LoginPage(page);
    await login.open();
    await login.login(creds);
    await new InventoryPage(page).title.waitFor();
  },

  pages: [
    { key: 'login', path: '', ready: p => new LoginPage(p).submit, smoke: true, a11y: true, visual: true },
    { key: 'inventory', path: 'inventory.html', user: 'standard', ready: p => new InventoryPage(p).items.first(), smoke: true, a11y: true, visual: true },
  ],

  api: [
    { key: 'home', title: 'หน้าแรกตอบ 200', path: '', status: 200 },
    { key: 'not-found', title: 'path ที่ไม่มีตอบ 404', path: 'bot-tester-not-found', status: 404 },
  ],

  // SPA บน GitHub Pages: เปิด *.html ตรงๆ เซิร์ฟเวอร์ตอบ 404 แล้วหน้าเว็บจัดการต่อเอง จึงไม่ใช่ลิงก์เสีย
  links: { maxPages: 5, external: false, ignore: ['saucedemo\\.com/.+\\.html$'] },

  explore: {
    user: 'standard', maxDepth: 3, maxPages: 12, maxActions: 15,
    forbidden: ['logout', 'reset app'], // กดแล้วเซสชันหลุดหรือข้อมูลหาย เดินต่อไม่ได้
    ignore: ['404 GET https://www\\.saucedemo\\.com/.+\\.html', 'backtrace\\.io', 'Permissions policy violation'],
  },

  knownIssues: {
    'TC-SD-05-01': 'บั๊กจงใจของ problem_user: ทุกชิ้นใช้รูปเดียวกัน',
    'TC-SD-05-02': 'บั๊กจงใจของ problem_user: เพิ่มสินค้าบางชิ้นไม่ได้',
    'TC-SD-05-03': 'บั๊กจงใจของ problem_user: การเรียงไม่ทำงาน',
    'TC-SD-05-04': 'บั๊กจงใจของ problem_user: พิมพ์นามสกุลแล้วไปทับช่องชื่อ',
  },
});
