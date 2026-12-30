// เว็บจำลองที่ฝังบั๊กไว้ ใช้พิสูจน์ว่าบอทจับบั๊กได้จริงและไม่กดปุ่มต้องห้าม
import { createServer } from 'node:http';

export const PORT = 4599;
export const TOKEN = 'selftest-token-123';
/** ทุก request ที่เข้ามา ใช้เช็กว่าปุ่มอันตรายไม่เคยถูกกด */
export const hits: string[] = [];

export const server = createServer((req, res) => {
  const url = new URL(req.url!, `http://127.0.0.1:${PORT}`);
  hits.push(`${req.method} ${url.pathname}`);
  const send = (status: number, body: unknown, type = 'application/json') => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8` });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };

  if (url.pathname.startsWith('/api/')) {
    if (req.headers.authorization !== `Bearer ${TOKEN}` && url.pathname !== '/api/leaky') return send(401, { error: 'unauthorized' });
    if (url.pathname === '/api/items') return send(url.searchParams.get('page') === '-1' ? 422 : 200, { items: [{ id: 1 }] });
    if (url.pathname === '/api/leaky') return send(200, { items: 'ผิดชนิด' });
  }
  return send(404, 'not found', 'text/plain');
});
