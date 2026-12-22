// For a new medicine, one gentle question about a common, well-known effect. A "yes" only tells the doctor and family.
// This is a small hand-written table, not AI. Anything not listed gets the generic question.

import { P } from './i18n/index.js';

// One question, in every language. The newer languages keep their ten questions in lib/i18n, in the order of TABLE below (the general question last).
const Q = (hi, en) => ({ hi, en });

const TABLE = [
  [/amlodipine/i, Q('क्या पैरों या टखनों में सूजन है?', 'Is there any swelling in your feet or ankles?')],
  [/metformin/i, Q('क्या पेट में गड़बड़ी या जी मिचलाना है?', 'Has your stomach been upset, or do you feel sick?')],
  [/atorvastatin|rosuvastatin|simvastatin/i, Q('क्या मांसपेशियों में दर्द या अकड़न है?', 'Do your muscles ache or feel stiff?')],
  [/telmisartan|losartan|olmesartan|enalapril|ramipril|atenolol|metoprolol|bisoprolol|prazosin/i, Q('क्या उठते-बैठते चक्कर आते हैं?', 'Do you feel dizzy when you stand up?')],
  [/glimepiride|gliclazide|glipizide|insulin/i, Q('क्या कभी पसीना, कंपकंपी या बहुत भूख लगी है?', 'Have you had sweating, shaking or sudden hunger?')],
  [/pantoprazole|omeprazole|esomeprazole|rabeprazole/i, Q('क्या पेट दर्द या कब्ज़ है?', 'Do you have stomach pain or constipation?')],
  [/aspirin|clopidogrel|ecosprin/i, Q('क्या मसूड़ों या नाक से ख़ून आया है?', 'Have you had any bleeding from the gums or nose?')],
  [/levothyroxine|thyroxine/i, Q('क्या दिल तेज़ धड़कता है या घबराहट होती है?', 'Does your heart race, or do you feel restless?')],
  [/furosemide|torsemide|hydrochlorothiazide|chlorthalidone/i, Q('क्या बहुत प्यास, कमज़ोरी या पैरों में ऐंठन है?', 'Do you feel very thirsty, weak, or have leg cramps?')],
];

const GENERIC = Q('जब से यह दवाई शुरू की है, क्या कुछ नया या अलग लग रहा है?', 'Since starting this medicine, have you felt anything new or different?');

const baseName = (name) => String(name).replace(/\d.*$/, '').trim();
export const NEW_DAYS = 14;

export const isNew = (m, now = Date.now()) => {
  const started = Date.parse(m.startDate);
  return Number.isFinite(started) && now - started < NEW_DAYS * 86_400_000;
};

// Which medicine to ask about today: the newest one still inside its first two weeks.
export function effectQuestion(elder, now = Date.now()) {
  const fresh = elder.meds.filter((m) => isNew(m, now)).sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate));
  const m = fresh[0];
  if (!m) return null;
  const hit = TABLE.find(([re]) => re.test(m.name));
  const at = hit ? TABLE.indexOf(hit) : TABLE.length;
  const q = { ...(hit ? hit[1] : GENERIC) };
  for (const l in P) q[l] = P[l].eff[at];
  return { medicine: baseName(m.name), q };
}
