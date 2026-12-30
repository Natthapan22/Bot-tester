import type { Page } from '@playwright/test';
import { CheckoutPage } from '../../sites/saucedemo/pages/checkout.page.ts';
import { InventoryPage } from '../../sites/saucedemo/pages/inventory.page.ts';
import { fakeBuyer } from '../../src/data.ts';
import { expect, test } from '../../src/fixtures.ts';

async function toCheckout(page: Page) {
  const inventory = new InventoryPage(page);
  const checkout = new CheckoutPage(page);
  await test.step('เพิ่มสินค้า 2 ชิ้น > ตะกร้า > Checkout', async () => {
    await inventory.addButton('Sauce Labs Backpack').click();
    await inventory.addButton('Sauce Labs Bike Light').click();
    await inventory.cartLink.click();
    await checkout.start();
  });
  return checkout;
}

const accepted = [
  { id: 'TC-SD-04-01', name: 'ข้อมูลครบ', change: {} },
  { id: 'TC-SD-04-07', name: 'ชื่อยาว 1 ตัวอักษร', change: { firstName: 'A' } },
];
for (const c of accepted) {
  test(`${c.id} สั่งซื้อจนจบ: ${c.name}`, { tag: '@e2e' }, async ({ page, loginAs }) => {
    await loginAs('standard');
    const checkout = await toCheckout(page);
    await test.step(`กรอก${c.name} > Continue > Finish`, async () => {
      await checkout.fill({ ...fakeBuyer(c.id), ...c.change });
      await checkout.submit();
      await checkout.finish();
    });
    await expect(checkout.complete).toHaveText('Thank you for your order!');
  });
}

const rejected = [
  { id: 'TC-SD-04-02 TC-SD-04-06', field: 'firstName', error: 'First Name is required' },
  { id: 'TC-SD-04-03', field: 'lastName', error: 'Last Name is required' },
  { id: 'TC-SD-04-04', field: 'postalCode', error: 'Postal Code is required' },
];
for (const c of rejected) {
  test(`${c.id} สั่งซื้อไม่ได้: ${c.field} ว่าง`, { tag: '@e2e' }, async ({ page, loginAs }) => {
    await loginAs('standard');
    const checkout = await toCheckout(page);
    await test.step(`เว้น ${c.field} ว่าง > Continue`, async () => {
      await checkout.fill({ ...fakeBuyer(c.id), [c.field]: '' });
      await checkout.submit();
    });
    await expect(checkout.error).toContainText(c.error);
  });
}

test('TC-SD-04-05 ยอดรวมเท่ากับราคาสินค้าบวกภาษี', { tag: '@e2e' }, async ({ page, loginAs }) => {
  await loginAs('standard');
  const checkout = await toCheckout(page);
  await test.step('กรอกข้อมูล > Continue', async () => {
    await checkout.fill(fakeBuyer('TC-SD-04-05'));
    await checkout.submit();
  });
  await expect(checkout.prices).toHaveCount(2); // รอหน้าสรุปโหลดก่อนอ่านตัวเลข
  const prices = (await checkout.prices.allInnerTexts()).map(t => Number(t.replace('$', '')));
  const { subtotal, tax, total } = await checkout.totals();
  expect(subtotal, 'ราคาสินค้ารวม').toBeCloseTo(prices.reduce((a, b) => a + b, 0), 2);
  expect(total, 'ยอดรวม').toBeCloseTo(subtotal + tax, 2);
});

test('TC-SD-05-04 กรอกชื่อและนามสกุลได้ตามที่พิมพ์ (problem)', { tag: '@e2e' }, async ({ page, loginAs }) => {
  await loginAs('problem');
  const checkout = await toCheckout(page);
  const buyer = fakeBuyer('TC-SD-05-04');
  await test.step(`กรอก ${buyer.firstName} ${buyer.lastName}`, () => checkout.fill(buyer));
  await expect(checkout.firstName).toHaveValue(buyer.firstName);
  await expect(checkout.lastName).toHaveValue(buyer.lastName);
});
