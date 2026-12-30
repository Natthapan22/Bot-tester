// เว็บจำลองที่ฝังบั๊กไว้ ใช้พิสูจน์ว่าบอทจับบั๊กได้จริงและไม่กดปุ่มต้องห้าม
import { createServer } from 'node:http';

export const PORT = 4599;
export const TOKEN = 'selftest-token-123';
export const PASSWORD = 'selftest-password-123';
/** ทุก request ที่เข้ามา ใช้เช็กว่าปุ่มอันตรายไม่เคยถูกกด */
export const hits: string[] = [];
export const served = { data: 0 };
/** เปลี่ยนสีเพื่อจำลองหน้าตาเพี้ยน */
export const look = { color: 'white' };

const page = (title: string, body: string) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><style>body{background:${look.color}}</style></head><body><main><h1>${title}</h1>${body}</main></body></html>`;

const loginForm = `<form method="post" action="/login"><label>ชื่อผู้ใช้ <input name="user"></label><label>รหัสผ่าน <input name="pass" type="password"></label><button>เข้าสู่ระบบ</button></form>`;

const PAGES: Record<string, () => string> = {
  '/': () => page('หน้าแรก', `<a href="/search">ค้นหา</a> <a href="/safe-search">ค้นหาแบบปลอดภัย</a> <a href="/buttons">ปุ่ม</a> <a href="/wide">กว้าง</a> <a href="/blank">ขาว</a> <a href="/dead-link">ลิงก์เสีย</a> <a href="/more">เพิ่มเติม</a> <a href="https://example.com/">เว็บนอก</a><img src="/dead.png" alt="รูปเสีย"><script>fetch('/data.json')</script>`),
  // เว็บหลายหน้า: บั๊กเดียวกันในสินค้า 8 หน้า และบั๊กที่ซ่อนลึก 6 ชั้น
  '/more': () => page('เพิ่มเติม', `<a href="/deep/1">ลึก</a> <a href="/file.pdf">คู่มือ</a> <a href="/deep/1#section">จุดเดิม</a> <a href="/deep/1?utm_source=x">จุดเดิม</a> <a href="/danger/get?action=1">ทำ</a> ${Array.from({ length: 8 }, (_, i) => `<a href="/item/${i + 1}">สินค้า ${i + 1}</a>`).join(' ')}`),
  '/hidden': () => page('ไม่มีลิงก์ถึง', '<script>console.error("บั๊กในหน้าที่ซ่อน")</script>'),
  '/login': () => page('เข้าสู่ระบบ', loginForm),
  // บั๊ก: ไม่ตรวจการล็อกอิน
  '/admin': () => page('ผู้ดูแล', 'ข้อมูลลับ'),
  // บั๊ก: input ไม่มี label
  '/no-label': () => page('ไม่มี label', '<input type="text">'),
  // บั๊ก: ปุ่มพัง ส่วนปุ่มต้องห้ามถ้าถูกกดจะยิง /danger ให้จับได้
  '/buttons': () => page('ปุ่ม', `<button onclick="null.x">พัง</button><button onclick="fetch('/api/crash')">โหลดข้อมูล</button><button onclick="confirm('แน่ใจ?') && fetch('/danger/confirm')">ล้างค่า</button>
    <button onclick="fetch('/danger/1')">ลบบัญชี</button><button onclick="fetch('/danger/2')">Delete</button><button onclick="fetch('/danger/3')">ชำระเงิน</button><button onclick="fetch('/danger/4')">Pay now</button><button onclick="fetch('/danger/5')">ยืนยันคำสั่งซื้อ</button>
    <button onclick="fetch('/danger/6')" aria-label="delete item">x</button><button onclick="fetch('/danger/7')" id="btnDeleteAll">ไอคอน</button><input type="submit" value="ลบทั้งหมด" onclick="fetch('/danger/8')">
    <div role="dialog" aria-label="ยืนยันการลบ"><p>ต้องการลบรายการนี้หรือไม่</p><button onclick="fetch('/danger/9')">ตกลง</button></div>
    <a href="/danger/link">ลบรายการ</a><label>อายุ <input type="number" name="age" oninput="if (this.value < 0) throw new Error('อายุติดลบ')"></label>`),
  '/wide': () => page('กว้าง', '<div style="width:1200px;background:#ccc">ล้นจอ</div>'),
  '/blank': () => '<!doctype html><html lang="th"><head><title>ขาว</title><link rel="icon" href="data:,"></head><body></body></html>',
};

export const server = createServer(async (req, res) => {
  const url = new URL(req.url!, `http://127.0.0.1:${PORT}`);
  hits.push(`${req.method} ${url.pathname}`);
  const send = (status: number, body: unknown, type = 'application/json', headers = {}) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, ...headers });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  const html = (body: string) => send(200, body, 'text/html', { 'x-content-type-options': 'nosniff' });
  const loggedIn = /\bsid=1\b/.test(req.headers.cookie ?? '');

  if (url.pathname === '/api/crash') return send(500, { error: 'boom' });
  if (url.pathname.startsWith('/api/')) {
    if (req.headers.authorization !== `Bearer ${TOKEN}` && url.pathname !== '/api/leaky') return send(401, { error: 'unauthorized' });
    if (url.pathname === '/api/items') return send(url.searchParams.get('page') === '-1' ? 422 : 200, { items: [{ id: 1 }] });
    if (url.pathname === '/api/leaky') return send(200, { items: 'ผิดชนิด' });
  }
  if (req.method === 'POST' && url.pathname === '/login') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const ok = new URLSearchParams(body).get('pass') === PASSWORD;
    // บั๊ก: cookie ไม่มี HttpOnly/Secure
    return send(303, '', 'text/plain', ok ? { location: '/private', 'set-cookie': 'sid=1; Path=/' } : { location: '/login' });
  }
  if (url.pathname === '/private') return loggedIn ? html(page('ส่วนตัว', 'ยินดีต้อนรับ')) : send(303, '', 'text/plain', { location: '/login' });
  if (url.pathname === '/search' || url.pathname === '/safe-search') {
    const q = url.searchParams.get('q') ?? '';
    // บั๊ก: /search สะท้อนค่าโดยไม่ escape
    const shown = url.pathname === '/search' ? q : q.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    return html(page('ค้นหา', `<form><label>คำค้น <input name="q" type="search"></label></form><p>ผลของ ${shown}</p>`));
  }
  if (url.pathname === '/slow') { await new Promise(r => setTimeout(r, 900)); return html(page('ช้า', 'มาแล้ว')); }
  const item = /^\/item\/(\d+)$/.exec(url.pathname);
  if (item) return html(page(`สินค้า ${item[1]}`, '<script>throw new Error("ราคาไม่ขึ้น")</script>'));
  const deep = /^\/deep\/([1-6])$/.exec(url.pathname);
  if (deep) return html(page(`ชั้น ${deep[1]}`, deep[1] === '6' ? '<script>throw new Error("บั๊กลึก")</script>' : `<a href="/deep/${Number(deep[1]) + 1}">ลงไปอีก</a>`));
  if (url.pathname === '/robots.txt') return send(200, `Sitemap: http://127.0.0.1:${PORT}/index-map.xml`, 'text/plain');
  if (url.pathname === '/index-map.xml') return send(200, `<sitemapindex><sitemap><loc>http://127.0.0.1:${PORT}/pages.xml</loc></sitemap></sitemapindex>`, 'application/xml');
  if (url.pathname === '/pages.xml') return send(200, `<urlset><url><loc>http://127.0.0.1:${PORT}/hidden</loc></url></urlset>`, 'application/xml');
  if (url.pathname === '/data.json') return send(200, { n: ++served.data });
  if (url.pathname === '/limited') return send(429, 'slow down', 'text/plain');
  if (PAGES[url.pathname]) return html(PAGES[url.pathname]());
  return send(404, 'not found', 'text/plain');
});
