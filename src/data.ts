import { faker } from '@faker-js/faker';

/** seed จากข้อความ: เคสเดิมได้ข้อมูลเดิมทุกครั้ง ทำซ้ำบั๊กได้ */
export function seeded(key: string) {
  let h = 0;
  for (const c of key) h = (Math.imul(h, 31) + c.codePointAt(0)!) | 0;
  faker.seed(h >>> 0);
  return faker;
}

export function fakeBuyer(key: string) {
  const f = seeded(key);
  return { firstName: f.person.firstName(), lastName: f.person.lastName(), postalCode: f.location.zipCode('#####') };
}

/** ค่าปลอมตามชื่อช่อง ไม่รู้จักชื่อ = คำสุ่ม */
export function fakeField(field: string, key: string): string {
  const f = seeded(`${key}:${field}`);
  const n = field.toLowerCase();
  if (/first|^ชื่อ$|ชื่อจริง/.test(n)) return f.person.firstName();
  if (/last|surname|นามสกุล/.test(n)) return f.person.lastName();
  if (/e-?mail|อีเมล/.test(n)) return f.internet.email({ provider: 'example.com' });
  if (/phone|tel|โทร/.test(n)) return f.string.numeric({ length: 7, allowLeadingZeros: true }).replace(/^/, '000');
  if (/postal|zip|ไปรษณีย์/.test(n)) return f.location.zipCode('#####');
  if (/address|ที่อยู่/.test(n)) return f.location.streetAddress();
  if (/pass|รหัสผ่าน/.test(n)) return f.internet.password();
  if (/user|name|ชื่อ/.test(n)) return f.internet.username();
  if (/date|วัน/.test(n)) return f.date.soon({ days: 30, refDate: '2026-01-01' }).toISOString().slice(0, 10);
  if (/amount|price|qty|จำนวน|ราคา/.test(n)) return String(f.number.int({ min: 1, max: 99 }));
  return f.lorem.words(2);
}
