/** Telegram ogohlantirish. Oddiy matn (parse_mode yo'q). Token/ID faqat env'dan, hech qachon logga yozilmaydi. */

export async function sendTelegram(text: string, chatId = process.env.TELEGRAM_CHAT_ID): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Telegram xatosi foydalanuvchiga ta'sir qilmasin
  }
}

/** Like sendTelegram, but reports whether Telegram accepted the message (admin "test message"). Never throws. */
export async function sendTelegramChecked(text: string, chatId: string | undefined): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Explicit bot token + chat (NavDU: `telegram.notify` setting). Returns whether Telegram accepted the message.
 * Never throws; the token is never logged. Token format is validated before use (no path injection).
 */
export async function sendTelegramVia(token: string, chatId: string, text: string): Promise<boolean> {
  if (!token || !chatId || !/^\d{3,20}:[A-Za-z0-9_-]{20,80}$/.test(token)) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export function tashkentTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString("sv-SE", { timeZone: "Asia/Tashkent" });
  } catch {
    return new Date(ms).toISOString();
  }
}

/** next.config removeConsole bo'lsa ham ko'rinsin — stderr'ga to'g'ridan-to'g'ri. */
export function securityLog(obj: unknown): void {
  const line = `[security] ${JSON.stringify(obj)}\n`;
  if (typeof process !== "undefined" && process.stderr?.write) process.stderr.write(line);
  else console.warn(line);
}
