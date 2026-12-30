import { InventoryPage } from '../../sites/saucedemo/pages/inventory.page.ts';
import { LoginPage } from '../../sites/saucedemo/pages/login.page.ts';
import { credentials } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';

const rejected = [
  { id: 'TC-SD-01-02', name: 'รหัสผ่านผิด', user: 'standard', change: { password: 'wrong-password' }, error: 'Username and password do not match any user in this service' },
  { id: 'TC-SD-01-03', name: 'ชื่อผู้ใช้ว่าง', user: 'standard', change: { username: '' }, error: 'Username is required' },
  { id: 'TC-SD-01-04', name: 'รหัสผ่านว่าง', user: 'standard', change: { password: '' }, error: 'Password is required' },
  { id: 'TC-SD-01-05', name: 'ผู้ใช้ถูกล็อก', user: 'locked', change: {}, error: 'Sorry, this user has been locked out.' },
];
for (const c of rejected) {
  test(`${c.id} ล็อกอินไม่ได้: ${c.name}`, { tag: '@e2e' }, async ({ page, site }) => {
    const login = new LoginPage(page);
    await login.open();
    await test.step(`กรอกฟอร์มแบบ${c.name} แล้วกด Login`, () => login.login({ ...credentials(site, c.user), ...c.change }));
    await expect(login.error).toContainText(c.error);
    await expect(login.submit).toBeVisible();
  });
}

test('TC-SD-01-06 เปิดหน้าสินค้าโดยไม่ล็อกอิน', { tag: '@e2e' }, async ({ page }) => {
  const login = new LoginPage(page);
  await page.goto('inventory.html');
  await expect(login.submit).toBeVisible();
  await expect(login.error).toContainText('when you are logged in');
});

test('TC-SD-01-07 ออกจากระบบ', { tag: '@e2e' }, async ({ page, loginAs }) => {
  await loginAs('standard');
  await test.step('เมนู > Logout', () => new InventoryPage(page).logout());
  await expect(new LoginPage(page).submit).toBeVisible();
});
