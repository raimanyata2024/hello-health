// Copies the audio of the fixed exercise sentences (and only those) into assets/tts, so a hosted copy can play them.
// Nothing about a person is ever in these files: they are the same sentences for everyone.
//   node scripts/export-voice.js
import fs from 'node:fs';
import { fixedLines } from './fixed-lines.js';
import { filesFor } from '../lib/tts.js';

const out = new URL('../assets/tts/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
let n = 0; let missing = 0;
for (const { text, lang } of fixedLines()) {
  const files = filesFor(text, lang);
  if (!files.length) { missing++; continue; }
  for (const f of files) { fs.copyFileSync(f, new URL(f.split('/').pop(), out)); n++; }
}
console.log(`${n} audio files copied to assets/tts. ${missing} sentences have no audio yet (run scripts/warm-voice.js --any first).`);
