// A small Telegram bot for the family: ask how things are, and add a reading, without opening the website.
// It only answers chats that are registered (the family chat in .env, or a contact with a chat id). Everyone else is ignored.
import { db, callsOf, firstElder } from './store.js';
import { computeStats, reportText } from './stats.js';
import { addVital } from './records.js';
import { sendTelegram, phoneReady, placeCall } from './twilio.js';
import { startCall } from './conversation.js';
import { save } from './store.js';

const env = process.env;
const api = (method, params) =>
  fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(35_000),
  }).then((r) => r.json());

// Which person does this chat belong to? The family chat in .env is the first person's; contacts are matched by chat id.
function elderFor(chatId) {
  const id = String(chatId);
  const viaContact = db.elders.find((e) => e.contacts.some((c) => String(c.telegramChatId) === id));
  if (viaContact) return viaContact;
  return String(env.TELEGRAM_CHAT_ID) === id ? firstElder() : null;
}

const HELP = [
  'Hello Health commands:',
  '/status  how things look today',
  '/report  the weekly summary',
  '/callnow  ring the phone now',
  '/bp 140/90  add a blood pressure reading',
  '/sugar 120 [fasting|after]  add a sugar reading',
  '/weight 64  add a weight in kg',
].join('\n');

async function handle(chatId, textIn) {
  const elder = elderFor(chatId);
  if (!elder) return; // not a registered chat: say nothing
  const [cmd, ...args] = String(textIn).trim().split(/\s+/);
  const reply = (t) => sendTelegram(t, chatId);
  const name = elder.name;

  if (/^\/(start|help)/i.test(cmd)) return reply(HELP);

  if (/^\/status/i.test(cmd)) {
    const s = computeStats(elder, callsOf(elder));
    const next = s.timeline.find((t) => t.state === 'due' || t.state === 'upcoming');
    return reply([
      `${name}`,
      s.total ? `Doses taken: ${s.taken} of ${s.total} this week (${s.adherence}%)` : 'No completed calls this week',
      next ? `${next.state === 'due' ? 'Due now' : 'Next call'}: ${next.time}` : 'Today’s calls are done',
      `Tan-Mann score: body ${s.score.body.score ?? '–'}, mind ${s.score.mind.score ?? '–'}`,
      s.vitals.weekTotal ? `Readings this week: ${s.vitals.weekTotal - s.vitals.weekOut} of ${s.vitals.weekTotal} in range` : null,
      s.voice.drift ? 'Their conversations have changed from their usual. Consider telling the doctor.' : null,
    ].filter(Boolean).join('\n'));
  }

  if (/^\/report/i.test(cmd)) return reply(reportText(elder, computeStats(elder, callsOf(elder))));

  if (/^\/callnow/i.test(cmd)) {
    if (!phoneReady() || !elder.phone) return reply('Phone calls are not set up for this person.');
    try {
      const time = elder.meds.flatMap((m) => m.times).sort()[0] || '09:00';
      const call = startCall(elder, { time, mode: 'phone' });
      await placeCall(elder.phone, call.id);
      return reply(`Calling ${name} now.`);
    } catch (err) {
      save();
      return reply(`Could not place the call: ${err.message}`);
    }
  }

  try {
    if (/^\/bp/i.test(cmd)) {
      const m = /(\d{2,3})\s*[\/ ]\s*(\d{2,3})/.exec(args.join(' '));
      if (!m) return reply('Send it like: /bp 140/90');
      const { entry, out } = await addVital(elder, { kind: 'bp', sys: m[1], dia: m[2] }, 'family');
      return reply(`Saved ${entry.sys}/${entry.dia} for ${name}.${out ? ' It is outside the range that was set; the doctor was told.' : ' In the usual range.'}`);
    }
    if (/^\/sugar/i.test(cmd)) {
      const when = /after|pp/i.test(args.join(' ')) ? 'after_food' : /fast/i.test(args.join(' ')) ? 'fasting' : 'random';
      const { entry, out } = await addVital(elder, { kind: 'sugar', value: args[0], when }, 'family');
      return reply(`Saved sugar ${entry.value} mg/dL (${when.replace('_', ' ')}) for ${name}.${out ? ' It is outside the range that was set; the doctor was told.' : ' In the usual range.'}`);
    }
    if (/^\/weight/i.test(cmd)) {
      const { entry } = await addVital(elder, { kind: 'weight', value: args[0] }, 'family');
      return reply(`Saved weight ${entry.value} kg for ${name}.`);
    }
  } catch (err) {
    return reply(err.message);
  }
}

export async function startBot() {
  if (!env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT === 'off') return;
  let offset = 0;
  try {
    // Skip anything sent while the server was off, so old messages are not acted on.
    const first = await api('getUpdates', { offset: -1, timeout: 0 });
    const last = first.result?.[first.result.length - 1];
    if (last) offset = last.update_id + 1;
  } catch (err) {
    console.error('Telegram bot could not start:', err.message);
    return;
  }
  console.log('Telegram bot listening');
  (async function poll() {
    for (;;) {
      try {
        const res = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
        if (!res.ok) throw new Error(res.description || 'getUpdates failed');
        for (const u of res.result) {
          offset = u.update_id + 1;
          const m = u.message;
          if (m?.text?.startsWith('/')) await handle(m.chat.id, m.text).catch((e) => console.error('Bot command failed:', e.message));
        }
      } catch (err) {
        console.error('Telegram poll error:', err.message);
        await new Promise((r) => setTimeout(r, 10_000));
      }
    }
  })();
}
