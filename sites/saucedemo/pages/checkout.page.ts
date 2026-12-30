import type { Page } from '@playwright/test';

export interface Buyer { firstName: string; lastName: string; postalCode: string }

/** ตะกร้าและขั้นตอนสั่งซื้อ */
export class CheckoutPage {
  constructor(private page: Page) {}
  get names() { return this.page.getByTestId('inventory-item-name'); }
  get prices() { return this.page.getByTestId('inventory-item-price'); }
  get firstName() { return this.page.getByTestId('firstName'); }
  get lastName() { return this.page.getByTestId('lastName'); }
  get postalCode() { return this.page.getByTestId('postalCode'); }
  get error() { return this.page.getByTestId('error'); }
  get complete() { return this.page.getByTestId('complete-header'); }

  start() { return this.page.getByRole('button', { name: 'Checkout' }).click(); }
  submit() { return this.page.getByRole('button', { name: 'Continue' }).click(); }
  finish() { return this.page.getByRole('button', { name: 'Finish' }).click(); }

  async fill(b: Buyer) {
    await this.firstName.fill(b.firstName);
    await this.lastName.fill(b.lastName);
    await this.postalCode.fill(b.postalCode);
  }

  async totals() {
    const read = async (id: string) => Number((await this.page.getByTestId(id).innerText()).replace(/[^\d.]/g, ''));
    return { subtotal: await read('subtotal-label'), tax: await read('tax-label'), total: await read('total-label') };
  }
}
