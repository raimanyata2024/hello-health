// One place that tells the people around an elder. Severity decides who hears.
import { db, save, newId } from './store.js';
import { sendAlerts, sendTelegram, telegramReady } from './twilio.js';

// normal -> family only. high/urgent -> also the doctor and neighbour who registered a Telegram chat.
export async function notify(elder, text, { severity = 'normal', callId, kind = 'alert' } = {}) {
  const entry = { id: newId(), at: new Date().toISOString(), elderId: elder.id, callId, severity, kind, text, delivery: 'sending' };
  db.alerts.push(entry);
  // Sample people are not real: record the alert so it shows on screen, but never message anyone.
  if (elder.demo) {
    entry.delivery = 'Sample person: nothing was sent';
    save();
    return entry;
  }
  save();
  const extra = (elder.contacts || [])
    .filter((c) => c.telegramChatId && (c.role === 'family' || severity !== 'normal'))
    .map((c) => c.telegramChatId);
  entry.delivery = await sendAlerts(text, extra);
  save();
  return entry;
}

// A family message to the doctor goes only to the doctor's own Telegram chat (never the whole family chat).
export async function notifyDoctors(elder, text) {
  if (elder.demo) return 'Sample person: nothing was sent';
  const chats = [...new Set((elder.contacts || []).filter((c) => c.role === 'doctor' && c.telegramChatId).map((c) => c.telegramChatId))];
  if (!telegramReady() || !chats.length) return 'Saved. The doctor will see it in their portal.';
  const out = await Promise.all(chats.map((id) => sendTelegram(text, id)));
  return `Telegram ${out.every((x) => x === 'sent') ? 'sent' : 'not delivered to everyone'}`;
}

// Who a doctor's message reaches, in words the doctor can read: "Vikas (son), Anita (daughter)".
export function familyNames(elder) {
  return (elder.contacts || []).filter((c) => c.role === 'family').map((c) => c.name);
}
