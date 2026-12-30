/** ปุ่มและลิงก์ที่บอทห้ามแตะ ใช้ร่วมกันทั้ง explore และ @links */
const FORBIDDEN = /ลบ|ชำระ|จ่ายเงิน|ยืนยัน(คำสั่งซื้อ|การสั่งซื้อ|การลบ|การชำระ)|\b(delet|destroy|erase|pay|purchase|buy now|place order|confirm order|refund)/i;

const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-./]+/g, ' ').replace(/\s+/g, ' ');
export function isForbidden(text: string, extra: string[] = []): boolean {
  const t = words(text);
  return FORBIDDEN.test(t) || extra.some(w => t.toLowerCase().includes(w.toLowerCase()));
}
