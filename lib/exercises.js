// The daily 10-minute routine. A fixed, hand-written list of gentle movements (not AI-generated).
// A new mix each weekday, in two levels: seated only, or standing while holding a sturdy chair.

import { EX, SAFETY as SAFETY_NEW } from './i18n/exercises.js';

const E = (id, anim, level, hi, en, hiSteps, enSteps, seconds = 80) => ({ id, anim, level, seconds, name: { hi, en }, steps: { hi: hiSteps, en: enSteps } });

export const SAFETY = {
  hi: 'दर्द, चक्कर या साँस फूले तो तुरंत रुक जाइए। सहारे के लिए मज़बूत कुर्सी पास रखिए।',
  en: 'Stop at once if you feel pain, dizziness or breathlessness. Keep a sturdy chair close for support.',
};

const BREATHE_IN = E('breathe-in', 'breathe', 'seated', 'गहरी साँस (शुरुआत)', 'Deep breathing (start)',
  ['कुर्सी पर सीधे बैठिए। दोनों हाथ घुटनों पर रखिए।', 'नाक से धीरे-धीरे साँस अंदर लीजिए, गिनिए एक, दो, तीन।', 'अब मुँह से धीरे-धीरे साँस बाहर छोड़िए। इसे दोहराइए।'],
  ['Sit up straight on the chair. Rest your hands on your knees.', 'Breathe in slowly through your nose, counting one, two, three.', 'Now breathe out slowly through your mouth. Keep repeating.'], 60);

const BREATHE_OUT = E('breathe-out', 'breathe', 'seated', 'गहरी साँस (आख़िर में)', 'Deep breathing (finish)',
  ['आराम से बैठिए। आँखें हल्के से बंद कर लीजिए।', 'धीरे-धीरे साँस लीजिए और धीरे-धीरे छोड़िए।', 'बहुत बढ़िया! आज की कसरत पूरी होने वाली है।'],
  ['Sit comfortably. Close your eyes gently.', 'Breathe in slowly and breathe out slowly.', 'Very good! Today\'s exercise is almost done.'], 60);

const SEATED = [
  E('arms-up', 'arms-up', 'seated', 'हाथ ऊपर-नीचे', 'Arms up and down',
    ['कुर्सी पर सीधे बैठिए। दोनों हाथ धीरे-धीरे ऊपर उठाइए।', 'अब हाथ धीरे-धीरे नीचे लाइए।', 'साँस लेते हुए ऊपर, साँस छोड़ते हुए नीचे।'],
    ['Sit up straight. Slowly raise both arms up.', 'Now slowly bring your arms down.', 'Breathe in as you go up, breathe out as you come down.']),
  E('shoulder', 'shoulder', 'seated', 'कंधे घुमाइए', 'Shoulder rolls',
    ['दोनों हाथ कंधों पर रखिए या नीचे ढीले छोड़िए।', 'कंधों को धीरे-धीरे पीछे की ओर गोल घुमाइए।', 'अब कंधों को आगे की ओर गोल घुमाइए।'],
    ['Let your arms hang loose, or rest your fingers on your shoulders.', 'Slowly roll your shoulders backwards in circles.', 'Now roll your shoulders forwards.']),
  E('march-seated', 'march', 'seated', 'बैठे-बैठे चलिए', 'Marching in the chair',
    ['कुर्सी के किनारे को पकड़कर सीधे बैठिए।', 'एक पैर धीरे से ऊपर उठाइए, फिर नीचे रखिए।', 'अब दूसरा पैर। इसी तरह बारी-बारी से चलते रहिए।'],
    ['Sit tall and hold the sides of the chair.', 'Lift one foot gently, then put it down.', 'Now the other foot. Keep marching, one after the other.']),
  E('ankle', 'ankle', 'seated', 'टखने घुमाइए', 'Ankle circles',
    ['एक पैर थोड़ा ऊपर उठाइए।', 'टखने को धीरे-धीरे गोल घुमाइए, पहले एक तरफ़।', 'फिर दूसरी तरफ़। अब दूसरा पैर कीजिए।'],
    ['Lift one foot a little off the floor.', 'Slowly circle your ankle, first one way.', 'Then the other way. Now do the other foot.']),
  E('neck', 'neck', 'seated', 'गर्दन दाएँ-बाएँ', 'Gentle neck turns',
    ['सीधे बैठिए, कंधे ढीले रखिए।', 'गर्दन को धीरे से दाईं ओर मोड़िए और रुकिए।', 'अब धीरे से बाईं ओर। झटका मत दीजिए।'],
    ['Sit tall with relaxed shoulders.', 'Slowly turn your head to the right and pause.', 'Now slowly turn to the left. No jerking.']),
  E('wrist', 'wrist', 'seated', 'हाथ की उँगलियाँ', 'Hands and fingers',
    ['दोनों हाथ आगे फैलाइए।', 'मुट्ठी कसकर बंद कीजिए, फिर उँगलियाँ पूरी खोलिए।', 'अब कलाई को गोल घुमाइए।'],
    ['Stretch both hands out in front.', 'Close your fists tightly, then open your fingers wide.', 'Now circle your wrists.']),
  E('side-bend', 'side-bend', 'seated', 'बगल में झुकिए', 'Side bends',
    ['सीधे बैठिए। दायाँ हाथ सिर के ऊपर ले जाइए।', 'धीरे से बाईं ओर झुकिए, फिर सीधे हो जाइए।', 'अब हाथ बदलिए और दूसरी ओर झुकिए।'],
    ['Sit tall. Raise your right arm over your head.', 'Lean gently to the left, then come back up.', 'Now switch arms and lean the other way.']),
  E('leg-extend', 'leg-extend', 'seated', 'पैर सीधा कीजिए', 'Straighten the leg',
    ['कुर्सी पर पीछे टिककर बैठिए।', 'एक पैर आगे सीधा कीजिए, दो गिनती तक रोकिए।', 'धीरे से नीचे लाइए। फिर दूसरा पैर।'],
    ['Sit back in the chair.', 'Straighten one leg out in front and hold for a count of two.', 'Lower it slowly. Then the other leg.']),
  E('twist', 'twist', 'seated', 'कमर से हल्का मोड़', 'Gentle twist',
    ['सीधे बैठिए, हाथ सीने पर क्रॉस करके रखिए।', 'कमर से धीरे से दाईं ओर मुड़िए।', 'वापस बीच में आइए, फिर बाईं ओर मुड़िए।'],
    ['Sit tall with your arms crossed over your chest.', 'Gently twist from the waist to the right.', 'Come back to the middle, then twist to the left.']),
];

const STANDING = [
  E('sit-stand', 'sit-stand', 'standing', 'उठिए और बैठिए', 'Sit to stand',
    ['कुर्सी को दीवार के सामने रखिए। कुर्सी के आगे के हिस्से पर बैठिए।', 'हाथों के सहारे के बिना धीरे से खड़े होइए।', 'अब धीरे-धीरे वापस बैठिए। इसी तरह दोहराइए।'],
    ['Put the chair against a wall. Sit near the front edge.', 'Slowly stand up, using your hands only if you must.', 'Now slowly sit back down. Keep repeating.']),
  E('heel', 'heel', 'standing', 'एड़ियाँ उठाइए', 'Heel raises',
    ['कुर्सी का पिछला हिस्सा दोनों हाथों से पकड़कर खड़े होइए।', 'धीरे से पंजों के बल ऊपर उठिए।', 'अब धीरे से नीचे आइए।'],
    ['Stand holding the back of a chair with both hands.', 'Slowly rise up onto your toes.', 'Now slowly lower your heels.']),
  E('march-standing', 'march', 'standing', 'खड़े-खड़े चलिए', 'Marching on the spot',
    ['कुर्सी पकड़कर सीधे खड़े होइए।', 'एक घुटना धीरे से ऊपर उठाइए और नीचे रखिए।', 'अब दूसरा घुटना। आराम से बारी-बारी चलिए।'],
    ['Stand tall, holding the chair.', 'Gently lift one knee, then put it down.', 'Now the other knee. March calmly, one after the other.']),
  E('side-leg', 'side-leg', 'standing', 'पैर बगल में', 'Side leg lift',
    ['कुर्सी पकड़कर सीधे खड़े होइए।', 'एक पैर धीरे से बगल में उठाइए, सीधा रखिए।', 'धीरे से नीचे लाइए। फिर दूसरा पैर।'],
    ['Stand holding the chair.', 'Slowly lift one leg out to the side, keeping it straight.', 'Lower it slowly. Then the other leg.']),
];

const BY_ID = Object.fromEntries([BREATHE_IN, BREATHE_OUT, ...SEATED, ...STANDING].map((e) => [e.id, e]));
const shoulderPlus = ['arms-up', 'shoulder', 'neck', 'side-bend', 'twist', 'wrist'].map((id) => BY_ID[id]);

const POOLS = { seated: SEATED, standing: [...STANDING, ...shoulderPlus] };

// Every movement a doctor can choose from (the two breathing parts are always kept, at the start and the end).
export const LIBRARY = [...SEATED, ...STANDING].map((e) => ({ id: e.id, anim: e.anim, level: e.level, seconds: e.seconds, name: e.name }));
export const LIBRARY_IDS = new Set(LIBRARY.map((e) => e.id));
const MAX_MIDDLE = 9;

// Keep only real exercise ids, once each, at most `max` of them.
export const cleanIds = (list, max = 12) => [...new Set((Array.isArray(list) ? list : []).map(String).filter((id) => LIBRARY_IDS.has(id)))].slice(0, max);

// 60s warm-up + 6 x 80s + 60s cool-down = exactly 10 minutes. The mix shifts with the weekday (0 = Sunday).
// A doctor can take movements out (`remove`) or put others in (`add`) for one patient; the breathing stays.
export function routine(level = 'seated', weekday = new Date().getDay(), plan = {}) {
  const pool = POOLS[level] || POOLS.seated;
  const start = (weekday * 2) % pool.length;
  const drop = new Set(cleanIds(plan?.remove));
  let middle = Array.from({ length: 6 }, (_, i) => pool[(start + i) % pool.length]).filter((e) => !drop.has(e.id));
  for (const id of cleanIds(plan?.add)) if (!middle.some((e) => e.id === id) && middle.length < MAX_MIDDLE) middle.push(BY_ID[id]);
  return [BREATHE_IN, ...middle, BREATHE_OUT];
}

// A plan is fine only if every weekday still has at least one movement between the breathing parts.
export const planWorks = (level, plan) => [0, 1, 2, 3, 4, 5, 6].every((d) => routine(level, d, plan).length > 2);

export const totalSeconds = (list) => list.reduce((n, e) => n + e.seconds, 0);

// What the screen needs, in one language.
export function routineFor(level, lang, weekday, plan) {
  const list = routine(level, weekday, plan);
  return {
    level,
    seconds: totalSeconds(list),
    safety: SAFETY[lang] || SAFETY_NEW[lang] || SAFETY.en,
    // Hindi and English are written here; the other five come from lib/i18n/exercises.js (English if one is ever missing).
    steps: list.map((e) => {
      const t = EX[lang]?.[e.id];
      return { id: e.id, anim: e.anim, seconds: e.seconds, name: e.name[lang] || t?.[0] || e.name.en, lines: e.steps[lang] || t?.[1] || e.steps.en };
    }),
  };
}
