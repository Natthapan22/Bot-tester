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
});
