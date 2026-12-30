/** ส่งสรุปเข้า Discord/Telegram เฉพาะที่ตั้งค่าใน .env ส่งไม่ได้ก็ไม่ทำให้คำสั่งพัง */
export async function notify(text: string): Promise<string[]> {
  const { DISCORD_WEBHOOK_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } = process.env;
  const targets: [string, string, object][] = [];
  if (DISCORD_WEBHOOK_URL) targets.push(['Discord', DISCORD_WEBHOOK_URL, { content: text.slice(0, 1900), allowed_mentions: { parse: [] } }]);
  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) targets.push(['Telegram', `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, { chat_id: TELEGRAM_CHAT_ID, text: text.slice(0, 4000) }]);
  const sent: string[] = [];
  for (const [name, url, body] of targets) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
      if (res.ok) sent.push(name); else console.warn(`ส่ง ${name} ไม่ได้: HTTP ${res.status}`);
    } catch { console.warn(`ส่ง ${name} ไม่ได้: ต่อไม่ติด`); } // ไม่พิมพ์ error เพราะมี URL ที่เป็นความลับ
  }
  return sent;
}
