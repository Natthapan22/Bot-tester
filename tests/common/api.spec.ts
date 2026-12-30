import { z } from 'zod';
import { assertAllowed, loadSite, siteUrl } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';
import { throttle } from '../../src/throttle.ts';

const site = await loadSite();

for (const c of suiteCases(site, 'api')) {
  test(`${c.id} ${c.title}`, { tag: '@api' }, async ({ request }) => {
    const api = c.api!;
    const noToken = c.variant === 'no-token';
    const bad = c.variant && !noToken ? api.invalid![Number(c.variant)] : undefined;
    const url = siteUrl(site, bad?.path ?? api.path);
    const status = noToken ? api.noTokenStatus ?? 401 : bad?.status ?? api.status;
    assertAllowed(site, url);
    await throttle(url);

    const res = await test.step(`${api.method ?? 'GET'} ${url}`, () => request.fetch(url, {
      method: api.method ?? 'GET',
      data: bad?.body ?? api.body,
      headers: api.tokenEnv && !noToken ? { authorization: `Bearer ${process.env[api.tokenEnv]}` } : {},
    }));
    expect(res.status(), 'status code').toBe(status);

    if (status >= 400) {
      expect(await res.text(), 'error ต้องไม่เผย stack trace').not.toMatch(/\n\s+at .+:\d+:\d+|Traceback \(most recent|Exception in thread/);
    } else if (api.schema) {
      const parsed = api.schema.safeParse(await res.json());
      expect(parsed.error ? z.prettifyError(parsed.error).slice(0, 2000) : '', 'โครงสร้าง JSON').toBe('');
    }
  });
}
