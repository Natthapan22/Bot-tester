/** ปิดค่าความลับทุกตัวใน env ก่อนเขียนลงรายงานหรือส่งออก */
export function redact(text: string): string {
  for (const [k, v] of Object.entries(process.env)) {
    if (v && v.length >= 6 && /PASSWORD|TOKEN|SECRET|WEBHOOK|API_?KEY/i.test(k)) text = text.replaceAll(v, '***');
  }
  return text;
}
