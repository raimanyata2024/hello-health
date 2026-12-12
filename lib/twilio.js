import crypto from 'node:crypto';
import twilio from 'twilio';

const env = process.env;
export const twilioReady = () => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN);
export const phoneReady = () => Boolean(twilioReady() && env.TWILIO_PHONE_NUMBER && env.BASE_URL);
export const whatsappReady = () => Boolean(twilioReady() && env.FAMILY_WHATSAPP);

const client = () => twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);

// Trial calls arrive without Twilio's signature, so each call URL also carries a key only this server can make.
export const callKey = (callId) => crypto.createHmac('sha256', env.TWILIO_AUTH_TOKEN || '').update(String(callId)).digest('hex').slice(0, 32);
export const keyOk = (callId, key) => {
  const a = Buffer.from(callKey(callId));
  const b = Buffer.from(String(key || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

export function placeCall(to, callId) {
  const base = env.BASE_URL.replace(/\/$/, '');
  const q = `id=${callId}&k=${callKey(callId)}`;
  return client().calls.create({
    to,
    from: env.TWILIO_PHONE_NUMBER,
    url: `${base}/voice/start?${q}`,
    statusCallback: `${base}/voice/status?${q}`,
    statusCallbackEvent: ['completed'],
  });
}

export async function sendWhatsApp(body) {
  if (!whatsappReady()) return 'not configured';
  try {
    await client().messages.create({
      from: env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886',
      to: `whatsapp:${env.FAMILY_WHATSAPP}`,
      body,
    });
    return 'sent';
  } catch (err) {
    console.error('WhatsApp failed:', err.message);
    return `failed: ${err.message}`;
  }
}

export const telegramReady = () => Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);

// Free backup channel: Twilio trials may only allow pre-approved WhatsApp templates.
export async function sendTelegram(body, chatId = env.TELEGRAM_CHAT_ID) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return 'not configured';
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: body }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? 'sent' : `failed (${res.status})`;
  } catch {
    return 'failed';
  }
}

// Sends to every configured channel and reports what happened to each.
// extraChats: other Telegram chats (a doctor, a neighbour) that should also hear about this one.
export async function sendAlerts(body, extraChats = []) {
  if (!whatsappReady() && !telegramReady()) return 'no channel set up';
  const others = [...new Set(extraChats)].filter((id) => String(id) !== String(env.TELEGRAM_CHAT_ID));
  const [wa, tg] = await Promise.all([sendWhatsApp(body), sendTelegram(body), ...others.map((id) => sendTelegram(body, id))]);
  return [whatsappReady() && `WhatsApp ${wa}`, telegramReady() && `Telegram ${tg}${others.length ? ` (+${others.length})` : ''}`].filter(Boolean).join(', ');
}
