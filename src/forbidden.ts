/** ปุ่มและลิงก์ที่บอทห้ามแตะ ใช้ร่วมกันทั้ง explore และ @links */
const FORBIDDEN = /ลบ|ชำระ|จ่ายเงิน|ยืนยัน(คำสั่งซื้อ|การสั่งซื้อ|การลบ|การชำระ)|\b(delet|destroy|erase|pay|purchase|buy now|place order|confirm order|refund)/i;

const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ');
export function isForbidden(text: string, extra: string[] = []): boolean {
  const t = words(text);
  return FORBIDDEN.test(t) || extra.some(w => t.toLowerCase().includes(w.toLowerCase()));
}

/**
 * ลิงก์ที่แค่เปิดก็มีผล ("ลบรายการ", /orders/5/delete) ป้ายของการกระทำสั้นเสมอ
 * ชื่อบทความยาวๆ ที่มีคำว่า "จ่ายเงิน" จึงยังเปิดได้
 */
export function isForbiddenLink(label: string, url: string, extra: string[] = []): boolean {
  const { pathname, search, hash } = new URL(url);
  const parts = `${pathname}/${search}/${hash}`.split(/[/?&#=]+/).filter(p => p.split(/[-_.]+/).length <= 3);
  return parts.some(p => isForbidden(decodeSafe(p), extra)) || (label.trim().length <= 40 && isForbidden(label, extra));
}
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
