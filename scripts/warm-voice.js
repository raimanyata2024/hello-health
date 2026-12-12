// Makes the Gemini voice for every fixed exercise sentence once and keeps it on disk (data/tts), so the screen plays them instantly.
// Safe to stop and run again: sentences already made are skipped.
//   node --env-file=.env scripts/warm-voice.js          (Gemini voice; run it when the free allowance is fresh, e.g. the next morning)
//   node --env-file=.env scripts/warm-voice.js --any    (Gemini where possible, else this computer's own voice, right now)
import { fixedLines } from './fixed-lines.js';
import { geminiSpeech, geminiCached, speech as anySpeech, cached as _unused } from '../lib/tts.js';

// Default: the Gemini voice only (needs free allowance). With --any: Gemini where it works, otherwise this computer's own voice.
const ANY = process.argv.includes('--any');
const speech = ANY ? anySpeech : geminiSpeech;
const cached = ANY ? (t, l) => geminiCached(t, l) : geminiCached;

if (!process.env.GEMINI_API_KEY) { console.log('Set GEMINI_API_KEY in .env first.'); process.exit(1); }

const jobs = fixedLines();
const todo = jobs.filter((j) => !cached(j.text, j.lang));
console.log(`${jobs.length} sentences, ${jobs.length - todo.length} already made, ${todo.length} to make.`);

let done = 0; let waits = 0;
for (const j of todo) {
  for (let tries = 0; tries < 40; tries++) {
    try { await speech(j.text, j.lang); done++; console.log(`[${done}/${todo.length}] ${j.lang} ${j.text.slice(0, 50)}`); break; }
    catch (e) {
      if (!e.busy) { console.log('stopped:', e.message); process.exit(1); }
      waits++; await new Promise((r) => setTimeout(r, 20_000)); // free allowance is full: wait a little
    }
  }
}
console.log(`Done. Made ${done}, waited ${waits} times.`);
