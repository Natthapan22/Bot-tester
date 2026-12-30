import { InventoryPage } from '../../sites/saucedemo/pages/inventory.page.ts';
import { expect, test } from '../../src/fixtures.ts';

test('TC-SD-01-01 ล็อกอินด้วยบัญชีที่ถูกต้อง', { tag: ['@smoke', '@e2e'] }, async ({ page, loginAs }) => {
  await loginAs('standard');
  await expect(page).toHaveURL(/inventory\.html$/);
  await expect(new InventoryPage(page).items).toHaveCount(6);
});

test('TC-SD-03-01 เพิ่มสินค้าลงตะกร้า', { tag: ['@smoke', '@e2e'] }, async ({ page, loginAs }) => {
  const inventory = new InventoryPage(page);
  await loginAs('standard');
  await test.step('กด Add to cart ที่ Sauce Labs Backpack', () => inventory.addButton('Sauce Labs Backpack').click());
  await expect(inventory.removeButton('Sauce Labs Backpack')).toBeVisible();
  await expect(inventory.cartBadge).toHaveText('1');
});
