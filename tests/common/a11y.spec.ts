import AxeBuilder from '@axe-core/playwright';
import { loadSite } from '../../src/config.ts';
import { expect, test } from '../../src/fixtures.ts';
import { suiteCases } from '../../src/suites.ts';

for (const c of suiteCases(await loadSite(), 'a11y')) {
  test(`${c.id} ${c.title}`, { tag: '@a11y' }, async ({ page, open }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // กันวัดสีตอนกำลัง fade
    await open(c.page!);
    const { violations } = await test.step('สแกนด้วย axe (WCAG 2 A/AA)', () =>
      new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze());
    await info.attach('axe.json', { body: JSON.stringify(violations, null, 2), contentType: 'application/json' });
    const serious = violations.filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} จุด เช่น ${v.nodes[0].target.join(' ')}) ${v.helpUrl}`);
    expect(serious.join('\n'), 'ปัญหาระดับ serious/critical').toBe('');
  });
}
