// "दिमाग़ी कसरत": a one-minute word game in the call, a different one each day.
// Scoring is plain code (no AI), so it is fast, free and the same every time. It is exercise and a trend, not a test.

import { P, fill } from './i18n/index.js';

const DAY = 86_400_000;
const tz = () => process.env.TZ_NAME || 'Asia/Kolkata';
const norm = (s) => String(s || '').toLowerCase().replace(/[।.,!?]/g, ' ');
const has = (said, alts) => alts.some((a) => said.includes(a));

const WORDS = [
  [{ hi: 'आम', en: 'mango', alt: ['आम', 'aam', 'mango'] }, { hi: 'कुर्सी', en: 'chair', alt: ['कुर्सी', 'kursi', 'chair'] }, { hi: 'तारा', en: 'star', alt: ['तारा', 'तारे', 'tara', 'taara', 'star'] }],
  [{ hi: 'नदी', en: 'river', alt: ['नदी', 'nadi', 'river'] }, { hi: 'किताब', en: 'book', alt: ['किताब', 'kitab', 'book'] }, { hi: 'घर', en: 'house', alt: ['घर', 'ghar', 'house', 'home'] }],
  [{ hi: 'गुलाब', en: 'rose', alt: ['गुलाब', 'gulab', 'rose'] }, { hi: 'घड़ी', en: 'clock', alt: ['घड़ी', 'ghadi', 'clock', 'watch'] }, { hi: 'बादल', en: 'cloud', alt: ['बादल', 'badal', 'cloud'] }],
];

const FRUITS = [
  ['mango', ['आम', 'aam', 'mango']], ['banana', ['केल', 'kela', 'banana']], ['apple', ['सेब', 'seb', 'apple']],
  ['orange', ['संतर', 'santar', 'orange', 'मौसमी', 'mosambi']], ['grapes', ['अंगूर', 'angoor', 'grape']], ['papaya', ['पपीत', 'papit', 'papaya']],
  ['guava', ['अमरूद', 'amrud', 'guava']], ['melon', ['तरबूज', 'खरबूज', 'tarbooz', 'kharbooz', 'melon']], ['pomegranate', ['अनार', 'anar', 'pomegranate']],
  ['coconut', ['नारियल', 'nariyal', 'coconut']], ['litchi', ['लीची', 'litchi', 'lychee']], ['chikoo', ['चीकू', 'chikoo', 'sapota']],
  ['pineapple', ['अनानास', 'ananas', 'pineapple']], ['pear', ['नाशपाती', 'nashpati', 'pear']], ['dates', ['खजूर', 'khajoor', 'date']],
];

const NUMBER_WORDS = { बीस: 20, बीस्: 20, उन्नीस: 19, अठारह: 18, अट्ठारह: 18, सत्रह: 17, सोलह: 16, पंद्रह: 15, पन्द्रह: 15, चौदह: 14, तेरह: 13, twenty: 20, nineteen: 19, eighteen: 18, seventeen: 17, sixteen: 16, fifteen: 15, fourteen: 14, thirteen: 13 };

for (const L of Object.values(P)) Object.assign(NUMBER_WORDS, L.nums);

// A saying only makes sense in the language it comes from, so the newer languages play the weekday game on those days.
const gameOf = (game, lang) => (game.id === 'proverb' && P[lang] ? 'weekday' : game.id);
// "Word" and its stem (Telugu and Tamil add endings), so a spoken ending does not cost the point.
const alts = (w, en) => [w, w.length > 3 ? w.slice(0, -1) : w, en].filter(Boolean);

const PROVERBS = [
  { hi: 'जैसी करनी, वैसी ...', en: 'A stitch in time saves ...', ans: { hi: ['भरनी', 'bharni'], en: ['nine'] } },
  { hi: 'नाच न जाने, आँगन ...', en: 'Early to bed and early to ...', ans: { hi: ['टेढ़ा', 'टेड़ा', 'tedha'], en: ['rise'] } },
  { hi: 'ऊँट के मुँह में ...', en: 'Slow and steady wins the ...', ans: { hi: ['जीरा', 'jeera', 'zeera'], en: ['race'] } },
  { hi: 'बूँद-बूँद से भरता है ...', en: 'Practice makes a man ...', ans: { hi: ['घड़ा', 'ghada'], en: ['perfect'] } },
  { hi: 'जिसकी लाठी, उसकी ...', en: 'Where there is a will there is a ...', ans: { hi: ['भैंस', 'bhains'], en: ['way'] } },
];

const DAYS = [
  { hi: 'रविवार', en: 'sunday', alt: ['रविवार', 'इतवार', 'ravivar', 'itwar', 'sunday'] },
  { hi: 'सोमवार', en: 'monday', alt: ['सोमवार', 'somvar', 'monday'] },
  { hi: 'मंगलवार', en: 'tuesday', alt: ['मंगलवार', 'mangalvar', 'tuesday'] },
  { hi: 'बुधवार', en: 'wednesday', alt: ['बुधवार', 'budhvar', 'wednesday'] },
  { hi: 'गुरुवार', en: 'thursday', alt: ['गुरुवार', 'बृहस्पतिवार', 'वीरवार', 'guruvar', 'thursday'] },
  { hi: 'शुक्रवार', en: 'friday', alt: ['शुक्रवार', 'shukravar', 'friday'] },
  { hi: 'शनिवार', en: 'saturday', alt: ['शनिवार', 'shanivar', 'saturday'] },
];

export const dayKey = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(d);
const weekdayIdx = (key) => new Date(`${key}T12:00:00Z`).getUTCDay();
const dayNumber = (key) => Math.floor(Date.parse(`${key}T12:00:00Z`) / DAY);

export const GAME_IDS = ['recall', 'fruits', 'countdown', 'proverb', 'weekday'];

// Same game for everyone on the same day; it changes daily.
export const gameFor = (key = dayKey()) => {
  const n = dayNumber(key);
  const id = GAME_IDS[n % GAME_IDS.length];
  return { id, n, key };
};

const join = (lang, items) => items.join(', ');

// phase: 'a' = give the words (recall only), 'b' = ask (all games; for recall, the delayed recall at the end)
export function ask(game, lang, phase = 'b') {
  const L = P[lang];
  if (L) {
    const id = gameOf(game, lang);
    if (id === 'recall') return phase === 'a' ? L.gameIntro + fill(L.recallA, { w: recallWords(game, lang).join(', ') }) : L.recallB;
    return L.gameIntro + L[id === 'weekday' ? 'weekday' : id];
  }
  const hi = lang === 'hi';
  if (game.id === 'recall') {
    const set = WORDS[game.n % WORDS.length];
    const list = set.map((w) => w[lang]);
    if (phase === 'a') {
      return hi
        ? `अब एक छोटा सा खेल। तीन शब्द याद रखिए: ${join(lang, list)}। मैं आख़िर में पूछूँगी। एक बार दोहराइए।`
        : `Now a little game. Remember three words: ${join(lang, list)}. I will ask at the end. Please say them once.`;
    }
    return hi ? 'दिमाग़ी कसरत का आख़िरी हिस्सा: जो तीन शब्द मैंने शुरू में बताए थे, वे कौन से थे?' : 'Last part of our game: which three words did I tell you earlier?';
  }
  if (game.id === 'fruits') return hi ? 'अब एक छोटा सा खेल। तीन फलों के नाम बताइए।' : 'Now a little game. Name three fruits.';
  if (game.id === 'countdown') return hi ? 'अब एक छोटा सा खेल। बीस से पीछे की ओर गिनिए: बीस, उन्नीस, अठारह, और आगे।' : 'Now a little game. Count backwards from twenty: twenty, nineteen, eighteen, and on.';
  if (game.id === 'proverb') {
    const p = PROVERBS[game.n % PROVERBS.length];
    return hi ? `अब एक छोटा सा खेल। यह कहावत पूरी कीजिए: ${p.hi}` : `Now a little game. Finish this saying: ${p.en}`;
  }
  return hi ? 'अब एक छोटा सा खेल। बताइए, आज कौन सा दिन है?' : 'Now a little game. Can you tell me what day of the week it is today?';
}

export function score(game, said, lang) {
  const t = norm(said);
  const L = P[lang];
  if (L) {
    const id = gameOf(game, lang);
    if (id === 'recall') {
      const set = WORDS[game.n % WORDS.length];
      return { score: L.words[game.n % WORDS.length].filter((w, i) => has(t, alts(w, set[i].en))).length, max: 3 };
    }
    // The fruits and the weekday are scored below; fruit names differ a lot by region, so any three different words count.
    if (id === 'fruits') return { score: Math.min(3, new Set(t.split(/\s+/).filter((w) => w.length > 1)).size), max: 3 };
    if (id === 'weekday') {
      const i = weekdayIdx(game.key);
      return { score: has(t, [L.days[i], L.dayNames[i], ...DAYS[i].alt.filter((a) => /^[a-z]/.test(a))]) ? 1 : 0, max: 1 };
    }
  }
  if (game.id === 'recall') {
    const set = WORDS[game.n % WORDS.length];
    return { score: set.filter((w) => has(t, w.alt)).length, max: 3 };
  }
  if (game.id === 'fruits') return { score: Math.min(3, FRUITS.filter(([, alts]) => has(t, alts)).length), max: 3 };
  if (game.id === 'countdown') {
    const nums = t.split(/\s+/).map((w) => (/^\d+$/.test(w) ? Number(w) : NUMBER_WORDS[w])).filter((n) => Number.isFinite(n));
    let run = 0;
    let expect = 20;
    for (const n of nums) {
      if (n === expect) { run++; expect--; } else if (!run && n === 19) { run = 1; expect = 18; }
    }
    return { score: Math.min(5, run), max: 5 };
  }
  if (game.id === 'proverb') {
    const p = PROVERBS[game.n % PROVERBS.length];
    return { score: has(t, [...p.ans.hi, ...p.ans.en]) ? 1 : 0, max: 1 };
  }
  const today = DAYS[weekdayIdx(game.key)];
  return { score: has(t, today.alt) ? 1 : 0, max: 1 };
}

export const praise = (lang, s) => {
  const full = s.score === s.max;
  if (P[lang]) return P[lang].praise[full ? 'full' : s.score ? 'some' : 'none'];
  if (lang === 'hi') return full ? 'वाह, बिल्कुल सही! बहुत बढ़िया।' : s.score ? 'अच्छा प्रयास! रोज़ खेलने से और आसान होगा।' : 'कोई बात नहीं, यह खेल है। कल फिर खेलेंगे।';
  return full ? 'Wonderful, exactly right!' : s.score ? 'Good try! It gets easier with practice.' : "No worries, it's only a game. We will play again tomorrow.";
};

// Only the word-recall game needs words given up front and asked again at the end.
export const needsPhaseA = (game) => game.id === 'recall';

// The three words of the recall game, in one language (for screens that show them).
export const recallWords = (game, lang) => (P[lang] ? P[lang].words[game.n % WORDS.length] : WORDS[game.n % WORDS.length].map((w) => w[lang]));
