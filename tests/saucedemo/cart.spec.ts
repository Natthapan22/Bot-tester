import { CheckoutPage } from '../../sites/saucedemo/pages/checkout.page.ts';
import { InventoryPage } from '../../sites/saucedemo/pages/inventory.page.ts';
import { expect, test } from '../../src/fixtures.ts';

test('TC-SD-03-02 เอาสินค้าออกจากตะกร้า', { tag: '@e2e' }, async ({ page, loginAs }) => {
  const inventory = new InventoryPage(page);
  await loginAs('standard');
  await test.step('เพิ่ม Sauce Labs Backpack', () => inventory.addButton('Sauce Labs Backpack').click());
  await test.step('กด Remove', () => inventory.removeButton('Sauce Labs Backpack').click());
  await expect(inventory.addButton('Sauce Labs Backpack')).toBeVisible();
  await expect(inventory.cartBadge).toBeHidden();
});

for (const c of [{ id: 'TC-SD-03-03', user: 'standard' }, { id: 'TC-SD-05-02', user: 'problem' }]) {
  test(`${c.id} เพิ่มสินค้าครบ 6 ชิ้น (${c.user})`, { tag: '@e2e' }, async ({ page, loginAs }) => {
    const inventory = new InventoryPage(page);
    await loginAs(c.user);
    await test.step('กด Add to cart ทุกชิ้น', () => inventory.addAll());
    await expect(inventory.cartBadge).toHaveText('6');
  });
}

test('TC-SD-03-04 ชื่อและราคาในตะกร้าตรงกับหน้าสินค้า', { tag: '@e2e' }, async ({ page, loginAs }) => {
  const inventory = new InventoryPage(page);
  const cart = new CheckoutPage(page);
  await loginAs('standard');
  const names = await inventory.names.allInnerTexts();
  const prices = await inventory.prices.allInnerTexts();
  await test.step('เพิ่มทุกชิ้นแล้วเปิดตะกร้า', async () => {
    await inventory.addAll();
    await inventory.cartLink.click();
  });
  await expect(cart.names).toHaveText(names);
  await expect(cart.prices).toHaveText(prices);
});
