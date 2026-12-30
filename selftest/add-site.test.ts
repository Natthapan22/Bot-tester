import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitUrl } from '../src/add-site.ts';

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
