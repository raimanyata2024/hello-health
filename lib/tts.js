// A clear, natural voice for the browser screens (exercise steps, read-aloud, the practice call).
// Audio is made by Gemini text-to-speech and kept on disk, so a sentence is made once and then plays instantly.
// Order: Gemini voice (kept on disk) -> this computer's own Hindi / Indian English voice (macOS, unlimited) -> the browser's voice.
// The free Gemini allowance is small, so the computer's voice keeps things clear when it runs out.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isLang } from './langs.js';

// Made sentences are kept on disk. A hosted copy cannot write next to its code, so it writes to the temp folder instead
// and reads the fixed exercise sentences that ship with the project (assets/tts, made by scripts/export-voice.js).
const DIR = process.env.TTS_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'hh-tts') : path.resolve('data', 'tts'));
const BUNDLED = fileURLToPath(new URL('../assets/tts/', import.meta.url));
const bundledAudio = fs.existsSync(BUNDLED);
// Each model has its own free allowance, so a busy one hands over to the next.
const MODELS = (process.env.TTS_MODEL || 'gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts,gemini-2.5-flash-preview-tts,gemini-3.1-flash-tts-preview').split(',').map((s) => s.trim()).filter(Boolean);
const VOICE = process.env.TTS_VOICE || 'Sulafat'; // a warm, steady voice

export const ttsReady = () => Boolean(process.env.GEMINI_API_KEY) || bundledAudio;
const haveKey = () => Boolean(process.env.GEMINI_API_KEY);
const keyOf = (text, lang) => crypto.createHash('sha1').update(`${VOICE}|${lang}|${text}`).digest('hex');
const found = (name) => [DIR, BUNDLED].map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
const fileOf = (key) => found(`${key}.wav`) || path.join(DIR, `${key}.wav`);
const localFileOf = (key) => found(`${key}.local.wav`) || path.join(DIR, `${key}.local.wav`);
// The files that exist for one sentence (used to pick the fixed sentences for assets/tts).
export const filesFor = (text, lang) => { const k = keyOf(norm(text), langOf(lang)); return [`${k}.wav`, `${k}.local.wav`].filter((n) => fs.existsSync(path.join(DIR, n))).map((n) => path.join(DIR, n)); };
const LOCAL = { hi: process.env.TTS_LOCAL_HI || 'Lekha', en: process.env.TTS_LOCAL_EN || 'Rishi' };
const RATE = process.env.TTS_LOCAL_RATE || '150'; // words a minute: a little slower than normal
const localOk = () => process.platform === 'darwin' && process.env.TTS_LOCAL !== '0';

// 24 kHz, 16-bit, mono PCM from the API becomes a normal WAV file the browser can play.
function wavFromPcm(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function generate(text, budgetMs = 20_000) {
  let lastErr = null;
  const until = Date.now() + budgetMs;
  for (const model of MODELS) {
    if (Date.now() > until) break;
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        // The text is sent as it is: any instruction placed in front of it would be read out loud.
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
        }),
        signal: AbortSignal.timeout(Math.max(3000, until - Date.now())),
      });
    } catch (e) { lastErr = Object.assign(e, { busy: true }); continue; } // slow or unreachable: try the next voice model
    const data = await res.json().catch(() => ({}));
    const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (res.ok && part) {
      const raw = Buffer.from(part.inlineData.data, 'base64');
      const mime = part.inlineData.mimeType || '';
      return mime.includes('wav') ? raw : wavFromPcm(raw, Number(mime.match(/rate=(\d+)/)?.[1]) || 24000);
    }
    lastErr = Object.assign(new Error(data?.error?.message || `voice service ${res.status}`), { busy: res.status === 429 });
  }
  throw lastErr || new Error('voice unavailable');
}

const run = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args, { timeout: 30_000 }, (err) => (err ? reject(err) : resolve())));
async function localVoice(text, lang) {
  const tmp = path.join(os.tmpdir(), `hh-say-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  try {
    await run('say', ['-v', LOCAL[lang], '-r', RATE, '-o', `${tmp}.aiff`, '--', text]);
    await run('afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', '-c', '1', `${tmp}.aiff`, `${tmp}.wav`]);
    return fs.readFileSync(`${tmp}.wav`);
  } finally { fs.rm(`${tmp}.aiff`, () => {}); fs.rm(`${tmp}.wav`, () => {}); }
}

const norm = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600);
const langOf = (l) => (isLang(l) ? l : 'en');

// Only the Gemini voice (used to make the fixed sentences ahead of time; see scripts/warm-voice.js).
export const geminiCached = (text, lang) => fs.existsSync(fileOf(keyOf(norm(text), langOf(lang))));
export async function geminiSpeech(text, lang) {
  const clean = norm(text); const lg = langOf(lang);
  const file = fileOf(keyOf(clean, lg));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  if (!haveKey()) throw new Error('No voice key set');
  const wav = await generate(clean);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file, wav);
  return wav;
}

// One at a time keeps us inside the free limit and the machine calm; the same sentence asked twice is made once.
let chain = Promise.resolve();
const pending = new Map();
let geminiPausedUntil = 0; // after a "quota used up" or a slow answer, skip Gemini for a few minutes
export async function speech(text, lang) {
  const clean = norm(text); const lg = langOf(lang);
  if (!clean) throw new Error('Nothing to say');
  const key = keyOf(clean, lg);
  if (fs.existsSync(fileOf(key))) return fs.readFileSync(fileOf(key));
  if (fs.existsSync(localFileOf(key))) return fs.readFileSync(localFileOf(key));
  if (!pending.has(key)) {
    const job = chain.then(async () => {
      fs.mkdirSync(DIR, { recursive: true });
      if (haveKey() && Date.now() > geminiPausedUntil) {
        try { const wav = await generate(clean, 12_000); fs.writeFileSync(fileOf(key), wav); return wav; }
        catch { geminiPausedUntil = Date.now() + 3 * 60_000; }
      }
      // The computer's own voices exist here only for Hindi and Indian English; the other languages then use the browser's voice.
      if (!localOk() || !LOCAL[lg]) throw new Error('No voice available');
      const wav = await localVoice(clean, lg);
      fs.writeFileSync(localFileOf(key), wav);
      return wav;
    });
    chain = job.catch(() => {});
    pending.set(key, job);
    job.finally(() => pending.delete(key)).catch(() => {});
  }
  return pending.get(key);
}
export const cached = (text, lang) => geminiCached(text, lang);
