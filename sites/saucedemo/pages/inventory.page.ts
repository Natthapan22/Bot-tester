import type { Page } from '@playwright/test';

export type SortOption = 'az' | 'za' | 'lohi' | 'hilo';

export class InventoryPage {
  constructor(private page: Page) {}
  get title() { return this.page.getByText('Products', { exact: true }); }
  get items() { return this.page.getByTestId('inventory-item'); }
  get names() { return this.page.getByTestId('inventory-item-name'); }
  get prices() { return this.page.getByTestId('inventory-item-price'); }
  get images() { return this.items.getByRole('img'); }
  get sort() { return this.page.getByTestId('product-sort-container'); }
  get cartLink() { return this.page.getByTestId('shopping-cart-link'); }
  get cartBadge() { return this.page.getByTestId('shopping-cart-badge'); }

  item(name: string) { return this.items.filter({ hasText: name }); }
  addButton(name: string) { return this.item(name).getByRole('button', { name: 'Add to cart' }); }
  removeButton(name: string) { return this.item(name).getByRole('button', { name: 'Remove' }); }

  sortBy(option: SortOption) { return this.sort.selectOption(option); }
  async priceValues() { return (await this.prices.allInnerTexts()).map(t => Number(t.replace('$', ''))); }

  /** กดปุ่มของทุกชิ้นตามลำดับ ไม่รอว่าปุ่มเปลี่ยน เพื่อให้เทสต์ไปวัดผลที่ตัวเลขตะกร้า */
  async addAll() {
    for (const item of await this.items.all()) await item.getByRole('button', { name: /Add to cart|Remove/ }).click();
  }

  async logout() {
    await this.page.getByRole('button', { name: 'Open Menu' }).click();
    await this.page.getByTestId('logout-sidebar-link').click();
  }
}
