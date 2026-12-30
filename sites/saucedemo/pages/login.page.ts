import type { Page } from '@playwright/test';
import type { Credentials } from '../../../src/config.ts';

export class LoginPage {
  constructor(private page: Page) {}
  get username() { return this.page.getByRole('textbox', { name: 'Username' }); }
  get password() { return this.page.getByRole('textbox', { name: 'Password' }); }
  get submit() { return this.page.getByRole('button', { name: 'Login' }); }
  get error() { return this.page.getByTestId('error'); }

  open() { return this.page.goto(''); }

  async login({ username, password }: Credentials) {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
