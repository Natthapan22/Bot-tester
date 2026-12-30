import type { Page } from '@playwright/test';
import type { Manifest } from '../schema.ts';

export class HubPage {
  constructor(private page: Page) {}
  get cards() { return this.page.getByRole('main').getByRole('link').filter({ has: this.page.getByRole('heading', { level: 3 }) }); }
  get search() { return this.page.getByRole('searchbox', { name: 'ค้นหาบทเรียน' }); }
  get count() { return this.page.getByText(/^\d+ บท$/); }
  get menu() { return this.page.getByRole('navigation', { name: 'หมวดหมู่บทเรียน' }); }
  get themeButton() { return this.page.getByRole('button', { name: 'สลับโหมดสว่าง/มืด' }); }

  card(title: string) { return this.cards.filter({ hasText: title }); }
  filter(category: string) { return this.page.getByRole('main').getByRole('button', { name: category }); }
  theme() { return this.page.locator('html').getAttribute('data-theme'); }

  /** เปิดหน้าแรกและคืน manifest ชุดเดียวกับที่หน้าเว็บใช้ */
  async open(): Promise<Manifest> {
    const [res] = await Promise.all([this.page.waitForResponse(/\/manifest\.json/), this.page.goto('')]);
    const manifest = await res.json() as Manifest;
    await this.cards.first().waitFor();
    return manifest;
  }
}
