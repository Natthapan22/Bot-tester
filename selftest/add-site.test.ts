import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitUrl } from '../src/add-site.ts';
import type { Site } from '../src/config.ts';
import { PageQueue } from '../src/site-map.ts';

test('แยก URL เป็น baseURL กับหน้าแรก', () => {
  const cases: [string, string, string][] = [
    ['myapp.com', 'https://myapp.com/', ''],
    ['https://a.com/app', 'https://a.com/', 'app'],
    ['https://a.com/app/', 'https://a.com/app/', ''],
    ['https://a.com/shop/index.html?x=1#top', 'https://a.com/shop/', 'index.html?x=1#top'],
    ['http://localhost:3000/#/home', 'http://localhost:3000/', '#/home'],
    ['http://0.0.0.0:5173', 'http://localhost:5173/', ''],
    ['localhost:3000', 'http://localhost:3000/', ''],
  ];
  for (const [input, baseURL, path] of cases) assert.deepEqual([splitUrl(input).baseURL, splitUrl(input).path], [baseURL, path], input);
});

test('คิวสแกน: ตัดลิงก์ที่มีผล รวมหน้าซ้ำ และจำกัดตัวกรอง', () => {
  const site: Site = { name: 'x', dir: '', key: 'X', baseURL: 'https://a.com/', allowlist: ['a.com'], owned: false, pages: [] };
  const q = new PageQueue(site, 9);
  for (const u of ['/?ec_action=addtocart', '/cart?add-to-cart=5', '/p?_wpnonce=1', '/orders/5/delete', '/account/logout', 'https://b.com/']) assert.equal(new PageQueue(site, 9, ['logout']).add(new URL(u, site.baseURL).href, 1), null, u);
  assert.equal(q.add('https://a.com/blog/how-to-accept-credit-card-and-pay-later-online', 1), 'page', 'บทความต้องเปิดได้');
  for (const u of ['/s?a=1&b=2', '/s?&b=2&a=1', '/s?a=1&b=2&utm_source=x', '/s?a=1&b=2#top']) q.add(new URL(u, site.baseURL).href, 1);
  assert.equal(q.found.size, 2);
  for (let i = 0; i < 20; i++) { q.add(`https://a.com/s?price=${i}`, 1); q.add(`https://a.com/item?id=${i}`, 1); }
  assert.equal([...q.found].filter(u => u.includes('/s?')).length, 3);
  assert.equal(q.filtered.size, 18);
  assert.equal([...q.found].filter(u => u.includes('/item?')).length, 20, 'id คนละตัวคือคนละหน้า');
  // สินค้าหลายหน้าต้องไม่กินโควตาจนไม่ถึงหน้าแบบอื่น
  for (let i = 0; i < 50; i++) q.add(`https://a.com/product/${i}`, 1);
  q.add('https://a.com/help/contact', 5);
  assert.ok(Array.from({ length: 10 }, () => q.next()!.url).includes('https://a.com/help/contact'));
});
