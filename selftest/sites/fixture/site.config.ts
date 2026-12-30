import { z } from 'zod';
import { defineSite } from '../../../src/config.ts';
import { PORT } from '../../server.ts';

const items = z.object({ items: z.array(z.object({ id: z.number() })) });

export default defineSite({
  key: 'FX',
  baseURL: `http://127.0.0.1:${PORT}/`,
  allowlist: ['127.0.0.1'],
  owned: true,
  pages: [],
  api: [
    { key: 'items', title: 'รายการ', path: 'api/items', status: 200, schema: items, tokenEnv: 'FIXTURE_TOKEN', invalid: [{ key: 'page', title: 'หน้าติดลบ', path: 'api/items?page=-1', status: 422 }] },
    // บั๊กที่ฝังไว้: ไม่ตรวจ token และโครงสร้างผิด
    { key: 'leaky', title: 'API รั่ว', path: 'api/leaky', status: 200, schema: items, tokenEnv: 'FIXTURE_TOKEN' },
  ],
});
