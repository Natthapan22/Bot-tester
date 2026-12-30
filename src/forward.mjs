// ใน container คำว่า localhost คือตัว container เอง ไฟล์นี้ส่งต่อ localhost:<พอร์ต> ไปยังเครื่องจริง
// เว็บจึงยังเห็นตัวเองเป็น localhost ทุกอย่าง (redirect, cookie, allowedHosts ของ Vite)
import { connect, createServer } from 'node:net';

const ports = process.argv.slice(2).map(Number);
await Promise.all(ports.map(port => new Promise((ok, no) => {
  createServer(from => {
    const to = connect(port, 'host.docker.internal');
    from.pipe(to).pipe(from);
    from.on('error', () => to.destroy());
    to.on('error', () => from.destroy());
  }).once('error', no).listen(port, '127.0.0.1', ok);
})));
console.log('ready');
