import { InventoryPage, type SortOption } from '../../sites/saucedemo/pages/inventory.page.ts';
import { expect, test } from '../../src/fixtures.ts';

const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// เทสต์ชุดเดียวกันรันกับผู้ใช้ปกติและ problem_user (มีบั๊กจงใจ)
const imageCases = [{ id: 'TC-SD-02-01', user: 'standard' }, { id: 'TC-SD-05-01', user: 'problem' }];
for (const c of imageCases) {
  test(`${c.id} รูปสินค้า 6 ชิ้นไม่ซ้ำกัน (${c.user})`, { tag: '@e2e' }, async ({ page, loginAs }) => {
    const inventory = new InventoryPage(page);
    await loginAs(c.user);
    await expect(inventory.items).toHaveCount(6);
    const src = await inventory.images.evaluateAll(els => els.map(e => e.getAttribute('src')));
    expect(new Set(src).size, 'จำนวนรูปที่ไม่ซ้ำ').toBe(6);
  });
}

const sortCases: { id: string; by: SortOption; user: string; name: string }[] = [
  { id: 'TC-SD-02-02', by: 'az', user: 'standard', name: 'ชื่อ A ไป Z' },
  { id: 'TC-SD-02-03', by: 'za', user: 'standard', name: 'ชื่อ Z ไป A' },
  { id: 'TC-SD-02-04', by: 'lohi', user: 'standard', name: 'ราคาต่ำไปสูง' },
  { id: 'TC-SD-02-05', by: 'hilo', user: 'standard', name: 'ราคาสูงไปต่ำ' },
  { id: 'TC-SD-05-03', by: 'za', user: 'problem', name: 'ชื่อ Z ไป A' },
];
for (const c of sortCases) {
  test(`${c.id} เรียง${c.name} (${c.user})`, { tag: '@e2e' }, async ({ page, loginAs }) => {
    const inventory = new InventoryPage(page);
    await loginAs(c.user);
    await test.step(`เลือกเรียง${c.name}`, () => inventory.sortBy(c.by));
    if (c.by === 'az' || c.by === 'za') {
      const names = await inventory.names.allInnerTexts();
      const sorted = [...names].sort(text);
      expect(names).toEqual(c.by === 'az' ? sorted : sorted.reverse());
    } else {
      const prices = await inventory.priceValues();
      expect(prices).toEqual([...prices].sort((a, b) => (c.by === 'lohi' ? a - b : b - a)));
    }
  });
}
