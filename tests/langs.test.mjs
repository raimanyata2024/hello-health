// Seven languages: Hindi, English and the five newer ones. These tests do not judge the quality of a translation
// (a native speaker must do that); they make sure nothing is missing, so no screen or call ever goes blank or breaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGS, LANG_CODES, NEW_LANGS, normLang, phoneVoice } from '../lib/langs.js';
import { P } from '../lib/i18n/index.js';
import { EX, SAFETY } from '../lib/i18n/exercises.js';
import { LAB } from '../lib/i18n/labs.js';
import { lines, voices } from '../lib/script.js';
import { routine, routineFor } from '../lib/exercises.js';
import { gameFor, ask, score, praise, recallWords, GAME_IDS } from '../lib/brain.js';
import { yesNo, safetyCheck, classifyReply, companionReply } from '../lib/claude.js';
import { explainTest } from '../lib/labGlossary.js';
import { QUESTIONS } from '../lib/memories.js';
import { elderView } from '../lib/stats.js';

const keysOf = (o) => JSON.stringify(Object.keys(o).sort());

// The browser's own copy of the language list and the five dictionaries.
const load = (file) => {
  const I18N = fs.readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');
  const box = new Function(`${I18N}; return I18N;`)();
  for (const l of NEW_LANGS) new Function('I18N', fs.readFileSync(new URL(`../public/i18n/${l}.js`, import.meta.url), 'utf8'))(box);
  return box;
};
const B = load();

test('the browser and the server list the same seven languages', () => {
  assert.deepEqual(B.codes, LANG_CODES);
  assert.equal(LANG_CODES.length, 7);
  for (const l of B.langs) { assert.equal(l.native, LANGS[l.code].native); assert.equal(l.bcp, LANGS[l.code].bcp); }
  assert.equal(normLang('xx'), 'hi');
  assert.equal(phoneVoice('ta').twilioLang, 'ta-IN');
  assert.equal(voices.te.twilioLang, 'te-IN');
});

test('every newer language has the same phone-call sentences as Bengali', () => {
  for (const l of NEW_LANGS) {
    assert.equal(keysOf(P[l]), keysOf(P.bn), `${l} keys`);
    assert.equal(keysOf(P[l].took), keysOf(P.bn.took));
    assert.equal(P[l].mem.length, QUESTIONS.length, `${l} memory questions`);
    assert.equal(P[l].eff.length, 10, `${l} side-effect questions`);
    assert.equal(P[l].warm.length, 3);
    assert.equal(P[l].words.length, 3);
    for (const [k, v] of Object.entries(P[l])) assert.ok(v && (typeof v !== 'string' || v.trim()), `${l}.${k} is empty`);
  }
});

test('a medicine call speaks every step in every language', () => {
  const meds = [{ name: 'Amlodipine 5 mg', dose: '1 tablet', food: 'after_food', purpose: 'BP', looks: 'white round' }];
  const call = { distress: false, lonely: false, symptoms: [], severity: 'none', selfHarm: false };
  for (const l of LANG_CODES) {
    const out = [
      lines.greet(l, { name: 'Savitri', meds, time: '08:00', keys: true }), lines.weather(l, 'hot'), lines.weather(l, 'cold'),
      lines.ackTook(l, 'taken'), lines.ackTook(l, 'not_yet'), lines.ackTook(l, 'missed'), lines.ackTook(l, 'confused'),
      lines.moodAsk(l, true), lines.ackMood(l, call), lines.ackMood(l, { ...call, lonely: true }), lines.ackMood(l, { ...call, distress: true }), lines.ackMood(l, { ...call, symptoms: ['pain'] }),
      lines.exerciseAsk(l, true), lines.ackExercise(l, 'yes'), lines.ackExercise(l, 'no'),
      lines.effectAsk(l, { medicine: 'Amlodipine', q: { hi: 'x', en: 'Is there any swelling?', ...Object.fromEntries(NEW_LANGS.map((n) => [n, P[n].eff[0]])) } }, true),
      lines.ackEffect(l, 'yes'), lines.ackEffect(l, 'no'), lines.memoryAsk(l, { hi: 'a', en: 'b', ...Object.fromEntries(NEW_LANGS.map((n) => [n, P[n].mem[0]])) }), lines.ackMemory(l),
      lines.followup(l, { daysLeft: 0, what: 'Dr Rao' }), lines.followup(l, { daysLeft: 1, what: 'Dr Rao' }), lines.repeatQuestion(l, true), lines.repeatQuestion(l, false), lines.sorry(l),
      lines.goodbye(l, { severity: 'none', symptoms: [], selfHarm: true, distress: false }), lines.goodbye(l, { severity: 'urgent', symptoms: [], selfHarm: false, distress: false }),
      lines.goodbye(l, { severity: 'none', symptoms: [], selfHarm: false, distress: true }), lines.goodbye(l, { severity: 'none', symptoms: ['pain'], selfHarm: false, distress: false }),
      lines.goodbye(l, { severity: 'none', symptoms: [], selfHarm: false, distress: false }), lines.noAnswer(l),
    ];
    out.forEach((t, i) => assert.ok(typeof t === 'string' && t.trim().length > 3 && !/undefined|\{\w+\}/.test(t), `${l} line ${i}: "${t}"`));
    // The helpline and emergency numbers must be in the serious messages.
    const urgent = lines.goodbye(l, { severity: 'urgent', symptoms: [], selfHarm: false, distress: false });
    assert.match(urgent, /108|१०८|एक सौ आठ/);
    assert.match(lines.goodbye(l, { severity: 'none', symptoms: [], selfHarm: true, distress: false }), /14416|१४४१६|चौदह चार एक छह/);
  }
});

test('the exercise routine is complete in every language', () => {
  const ids = new Set([...routine('seated'), ...routine('standing'), ...routine('seated', 0), ...routine('standing', 3)].map((e) => e.id));
  for (const l of NEW_LANGS) {
    assert.ok(SAFETY[l]);
    for (const id of ['breathe-in', 'breathe-out', 'arms-up', 'shoulder', 'march-seated', 'ankle', 'neck', 'wrist', 'side-bend', 'leg-extend', 'twist', 'sit-stand', 'heel', 'march-standing', 'side-leg']) {
      assert.equal(EX[l][id]?.[1]?.length, 3, `${l}/${id} needs a name and 3 steps`);
    }
  }
  for (const l of LANG_CODES) {
    for (const level of ['seated', 'standing']) {
      const r = routineFor(level, l, 2);
      assert.equal(r.seconds, 600);
      assert.ok(r.safety);
      for (const s of r.steps) { assert.ok(s.name && s.lines.length === 3 && s.lines.every(Boolean), `${l} ${s.id}`); }
    }
  }
  const en = routineFor('seated', 'en', 2); const ta = routineFor('seated', 'ta', 2);
  assert.equal(ta.steps.length, en.steps.length);
  assert.notEqual(ta.steps[1].name, en.steps[1].name);
  assert.ok(ids.size >= 10);
});

test('the browser dictionaries cover the same sentences in every newer language', () => {
  for (const l of NEW_LANGS) {
    assert.equal(keysOf(B.tr[l]), keysOf(B.tr.bn), `${l} sentences`);
    assert.equal(keysOf(B.data[l]), keysOf(B.data.bn));
    assert.equal(keysOf(B.data[l].ex), keysOf(B.data.bn.ex), `${l} exercise words`);
    assert.equal(keysOf(B.data[l].coach), keysOf(B.data.bn.coach), `${l} camera messages`);
    assert.equal(keysOf(B.data[l].coachUi), keysOf(B.data.bn.coachUi), `${l} camera words`);
    assert.equal(keysOf(B.data[l].flag), keysOf(B.data.bn.flag));
    assert.equal(B.data[l].cheers.length, 6);
  }
  // Same camera messages as the English ones, so a missing key can never be spoken as "undefined".
  const src = fs.readFileSync(new URL('../public/poseCoach.js', import.meta.url), 'utf8');
  const mod = { exports: {} }; new Function('module', src)(mod);
  for (const l of NEW_LANGS) assert.equal(keysOf(B.data[l].coach), keysOf(mod.exports.COACH_TEXT.en));
  const ex = fs.readFileSync(new URL('../public/exercise.js', import.meta.url), 'utf8');
  const en = /en: \{ (start.*?) \},\n\};/s.exec(ex)[1].match(/(\w+):/g).map((s) => s.slice(0, -1)).sort();
  assert.deepEqual(Object.keys(B.data.bn.ex).sort(), en);
});

test('the browser looks sentences up, fills numbers and names, and falls back to English', () => {
  assert.equal(B.t('hi', 'हिन्दी', 'English'), 'हिन्दी');
  assert.equal(B.t('en', 'हिन्दी', 'English'), 'English');
  assert.equal(B.t('ta', 'x', 'Back'), B.tr.ta.Back);
  assert.equal(B.t('ta', 'x', 'A sentence nobody translated'), 'A sentence nobody translated');
  assert.match(B.t('bn', 'x', '5 of 7 medicines taken'), /5.*7|7.*5/);
  assert.match(B.t('gu', 'x', '12 min done'), /12/);
  assert.match(B.tf('mr', 'x', 'This is {0}.', 'BP'), /BP/);
  assert.equal(B.pick({ hi: 'a', en: 'b' }, 'te'), 'b');
  assert.equal(B.pick({ hi: 'a', en: 'b', te: 'c' }, 'te'), 'c');
  assert.equal(B.part('coach', 'ta', { hi: 1, en: 2 }), B.data.ta.coach);
  assert.equal(B.part('coach', 'hi', { hi: 1, en: 2 }), 1);
});

test('the word game runs and scores in every language', () => {
  for (let day = 0; day < 15; day++) {
    const key = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
    const game = gameFor(key);
    for (const l of LANG_CODES) {
      const q = ask(game, l, game.id === 'recall' ? 'a' : 'b');
      assert.ok(q.length > 8 && !/undefined/.test(q), `${l} ${game.id}: ${q}`);
      if (game.id === 'recall') assert.equal(recallWords(game, l).length, 3);
      const s = score(game, 'something', l);
      assert.ok(s.max >= 1 && s.score >= 0);
      assert.ok(praise(l, s));
    }
  }
  assert.ok(GAME_IDS.includes('proverb'));
  // The right answers score full marks.
  const recall = gameFor('2026-01-05');
  const forced = { ...recall, id: 'recall' };
  for (const l of NEW_LANGS) assert.equal(score(forced, recallWords(forced, l).join(' '), l).score, 3, l);
  const week = { id: 'weekday', key: '2026-01-05' }; // a Monday
  for (const l of NEW_LANGS) assert.equal(score(week, P[l].dayNames[1], l).score, 1, `${l} Monday`);
  for (const l of NEW_LANGS) assert.equal(score({ id: 'countdown' }, Object.keys(P[l].nums).filter((w) => P[l].nums[w] === 20)[0] + ' ' + Object.keys(P[l].nums).filter((w) => P[l].nums[w] === 19)[0], l).score, 2, `${l} countdown`);
});

test('yes, no and danger words are understood in the newer languages', async () => {
  const yes = ['হ্যাঁ, খেয়েছি', 'हो, घेतलं', 'అవును, వేసుకున్నాను', 'ஆம், சாப்பிட்டேன்', 'હા, લીધી'];
  const no = ['না, খাইনি', 'नाही, घेतलं नाही', 'లేదు, వేసుకోలేదు', 'இல்லை, சாப்பிடவில்லை', 'ના, લીધી નથી'];
  for (const t of yes) assert.equal(yesNo(t), 'yes', t);
  for (const t of no) assert.equal(yesNo(t), 'no', t);
  for (const t of yes) assert.equal((await classifyReply(t, 'q', 50)).status, 'taken', t);
  for (const t of no) assert.equal((await classifyReply(t, 'q', 50)).status, 'missed', t);
  const danger = ['আমার বুকে ব্যথা করছে', 'माझ्या छातीत दुखतंय', 'నాకు ఛాతీలో నొప్పి ఉంది', 'எனக்கு நெஞ்சு வலி', 'મને છાતીમાં દુખાવો થાય છે'];
  for (const t of danger) assert.equal(safetyCheck(t).urgent, true, t);
  const harm = ['আমি মরে যেতে চাই', 'मला जगायचं नाही', 'నాకు బతకాలని లేదు', 'நான் சாக வேண்டும்', 'મારે જીવવું નથી'];
  for (const t of harm) assert.equal(safetyCheck(t).selfHarm, true, t);
  assert.equal(safetyCheck('আজ আমি ভালো আছি').urgent, false);
  // A kind reply in the person's own language, never blank
  for (const l of NEW_LANGS) { const r = await companionReply([], 'hello', l); assert.ok(r.reply); }
  for (const l of NEW_LANGS) assert.equal((await companionReply([], harm[NEW_LANGS.indexOf(l)], l)).reply, P[l].hard);
});

test('lab words, the health-page sentence and the call hints exist in every language', () => {
  for (const l of NEW_LANGS) { assert.equal(Object.keys(LAB[l].def).length, 24); assert.ok(LAB[l].word.ask); }
  const m = explainTest({ name: 'HbA1c', value: '9' }).meaning;
  for (const l of LANG_CODES) assert.ok(m[l] && m[l].length > 10, l);
  const v = elderView({}, { vitals: { bp: [{ at: new Date().toISOString(), out: true }], sugar: [{ at: new Date().toISOString(), out: false }] } });
  for (const l of LANG_CODES) { assert.ok(v.bp[l]); assert.ok(v.sugar[l]); }
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  for (const l of NEW_LANGS) assert.match(server, new RegExp(`\\n  ${l}: \\{ took:`), `${l} speech hints`);
});
