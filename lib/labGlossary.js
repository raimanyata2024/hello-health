import { LAB } from './i18n/labs.js';
import { LANG_CODES } from './langs.js';

// What common lab tests measure, in plain words. These are definitions only, never a diagnosis.
// A test that is not listed here still shows its value and range, just without an explanation.

const T = (key, match, hi_name, en_name, hi, en, low, high, unit) => ({ key, match, hi_name, en_name, hi, en, low, high, unit });

export const GLOSSARY = [
  T('hba1c', /hba1c|glycosylated|glycated|a1c/i, 'HbA1c', 'HbA1c', 'पिछले लगभग 3 महीने की औसत शुगर', 'Your average blood sugar over the last 3 months', 4, 5.6, '%'),
  T('fbs', /fasting.*(glucose|sugar)|\bfbs\b|\bfbg\b|glucose.*fasting/i, 'खाली पेट शुगर', 'Fasting sugar', 'सुबह खाली पेट ख़ून में शुगर', 'Blood sugar in the morning before eating', 70, 99, 'mg/dL'),
  T('ppbs', /post.?prandial|\bppbs\b|after.*(meal|food)/i, 'खाने के बाद शुगर', 'Sugar after food', 'खाना खाने के दो घंटे बाद ख़ून में शुगर', 'Blood sugar two hours after a meal', 70, 139, 'mg/dL'),
  T('rbs', /random.*(glucose|sugar)|\brbs\b/i, 'शुगर (कभी भी)', 'Random sugar', 'किसी भी समय ख़ून में शुगर', 'Blood sugar at any time of day', 70, 140, 'mg/dL'),
  T('hb', /h(a)?emoglobin|\bhb\b|\bhgb\b/i, 'हीमोग्लोबिन', 'Haemoglobin', 'ख़ून में ऑक्सीजन ले जाने वाला तत्व', 'The part of blood that carries oxygen', 12, 16, 'g/dL'),
  T('creat', /creatinine/i, 'क्रिएटिनिन', 'Creatinine', 'दिखाता है कि गुर्दे ख़ून को कितना साफ़ कर रहे हैं', 'Shows how well the kidneys are cleaning the blood', 0.6, 1.3, 'mg/dL'),
  T('urea', /\burea\b|\bbun\b/i, 'यूरिया', 'Urea', 'गुर्दों के काम से जुड़ा एक और माप', 'Another measure linked to kidney work', 15, 45, 'mg/dL'),
  T('chol', /total.*cholesterol|^cholesterol$/i, 'कुल कोलेस्ट्रॉल', 'Total cholesterol', 'ख़ून में चर्बी की कुल मात्रा', 'Total fat in the blood', 0, 199, 'mg/dL'),
  T('ldl', /\bldl\b/i, 'LDL (ख़राब कोलेस्ट्रॉल)', 'LDL ("bad" cholesterol)', 'ख़ून की नसों में जमने वाली चर्बी', 'The fat that can build up in blood vessels', 0, 99, 'mg/dL'),
  T('hdl', /\bhdl\b/i, 'HDL (अच्छा कोलेस्ट्रॉल)', 'HDL ("good" cholesterol)', 'नसों से चर्बी हटाने में मदद करने वाला कोलेस्ट्रॉल', 'The cholesterol that helps clear fat from vessels', 40, 200, 'mg/dL'),
  T('tg', /triglyceride/i, 'ट्राइग्लिसराइड', 'Triglycerides', 'ख़ून में एक तरह की चर्बी', 'A type of fat in the blood', 0, 149, 'mg/dL'),
  T('tsh', /\btsh\b|thyroid stim/i, 'TSH (थायराइड)', 'TSH (thyroid)', 'थायराइड ग्रंथि के काम का माप', 'A measure of how the thyroid gland is working', 0.4, 4.0, 'mIU/L'),
  T('vitd', /vitamin ?d|25.?oh/i, 'विटामिन D', 'Vitamin D', 'हड्डियों के लिए ज़रूरी विटामिन', 'The vitamin that keeps bones strong', 30, 100, 'ng/mL'),
  T('b12', /b.?12|cobalamin/i, 'विटामिन B12', 'Vitamin B12', 'नसों और ख़ून के लिए ज़रूरी विटामिन', 'A vitamin needed by nerves and blood', 200, 900, 'pg/mL'),
  T('uric', /uric/i, 'यूरिक एसिड', 'Uric acid', 'ख़ून में यूरिक एसिड की मात्रा, जोड़ों के दर्द से जुड़ी', 'Uric acid in the blood, linked to joint pain', 3.5, 7.2, 'mg/dL'),
  T('alt', /\balt\b|sgpt/i, 'SGPT (लिवर)', 'SGPT / ALT (liver)', 'लिवर के काम का माप', 'A measure related to the liver', 7, 56, 'U/L'),
  T('ast', /\bast\b|sgot/i, 'SGOT (लिवर)', 'SGOT / AST (liver)', 'लिवर और मांसपेशियों से जुड़ा माप', 'A measure related to liver and muscles', 5, 40, 'U/L'),
  T('na', /sodium/i, 'सोडियम', 'Sodium', 'ख़ून में नमक का एक तत्व', 'A salt in the blood', 135, 145, 'mmol/L'),
  T('k', /potassium/i, 'पोटैशियम', 'Potassium', 'दिल और मांसपेशियों के लिए ज़रूरी तत्व', 'A mineral needed by the heart and muscles', 3.5, 5.1, 'mmol/L'),
  T('ca', /calcium/i, 'कैल्शियम', 'Calcium', 'हड्डियों के लिए ज़रूरी तत्व', 'A mineral that keeps bones strong', 8.5, 10.5, 'mg/dL'),
  T('wbc', /wbc|white blood|leuco?cyte|tlc/i, 'सफ़ेद रक्त कण (WBC)', 'White blood cells', 'संक्रमण से लड़ने वाले कण', 'Cells that fight infection', 4000, 11000, '/µL'),
  T('plt', /platelet/i, 'प्लेटलेट', 'Platelets', 'ख़ून जमाने में मदद करने वाले कण', 'Cells that help blood clot', 150000, 450000, '/µL'),
  T('rbc', /\brbc\b|red blood/i, 'लाल रक्त कण (RBC)', 'Red blood cells', 'ऑक्सीजन ले जाने वाले कण', 'Cells that carry oxygen', 4.0, 5.5, 'million/µL'),
  T('esr', /\besr\b|sedimentation/i, 'ESR', 'ESR', 'शरीर में सूजन का एक सामान्य माप', 'A general measure of inflammation in the body', 0, 20, 'mm/hr'),
];

export const findTest = (name) => GLOSSARY.find((g) => g.match.test(String(name || '').trim())) || null;

// low | normal | high, from the report's own range when it has one, otherwise the usual one above.
export function flagOf(value, low, high) {
  if (!Number.isFinite(value)) return 'unknown';
  if (Number.isFinite(low) && value < low) return 'low';
  if (Number.isFinite(high) && value > high) return 'high';
  return 'normal';
}

// "a little high" or "quite high": how far outside the range, as a share of the range's top (or bottom).
function size(value, low, high) {
  const edge = value > high ? high : low;
  const gap = Math.abs(value - edge) / (Math.abs(edge) || 1);
  return gap <= 0.15 ? 'little' : 'quite';
}

const WORD = {
  hi: { little: { high: 'थोड़ी ज़्यादा', low: 'थोड़ी कम' }, quite: { high: 'काफ़ी ज़्यादा', low: 'काफ़ी कम' }, normal: 'ठीक है', ask: 'डॉक्टर से पूछिए।', unknown: 'कीमत साफ़ नहीं पढ़ी जा सकी।' },
  en: { little: { high: 'a little high', low: 'a little low' }, quite: { high: 'quite high', low: 'quite low' }, normal: 'in the usual range', ask: 'Ask your doctor.', unknown: 'The value could not be read clearly.' },
};

// Turns one test row from a report into everything a screen needs. The numbers are the doctor-confirmed ones.
export function explainTest(t) {
  const g = findTest(t.name);
  const value = Number(t.value);
  const low = Number.isFinite(Number(t.low)) && t.low !== '' && t.low !== null ? Number(t.low) : g?.low;
  const high = Number.isFinite(Number(t.high)) && t.high !== '' && t.high !== null ? Number(t.high) : g?.high;
  const flag = flagOf(value, low, high);
  const say = (lang) => {
    const w = WORD[lang] || LAB[lang].word;
    const what = g ? g[lang] || LAB[lang]?.def[g.key] || g.en : '';
    if (flag === 'unknown') return w.unknown;
    if (flag === 'normal') return `${what}${g ? ': ' : ''}${w.normal}`.trim();
    const how = w[size(value, low, high)][flag];
    return `${what}${g ? ': ' : ''}${how}. ${w.ask}`.trim();
  };
  return {
    name: t.name,
    label: { hi: g?.hi_name || t.name, en: g?.en_name || t.name },
    value: Number.isFinite(value) ? value : null,
    unit: t.unit || g?.unit || '',
    low: Number.isFinite(low) ? low : null,
    high: Number.isFinite(high) ? high : null,
    flag,
    known: Boolean(g),
    meaning: Object.fromEntries(LANG_CODES.map((l) => [l, say(l)])),
  };
}

export const explainLab = ({ image, ...lab }) => ({ ...lab, hasImage: Boolean(image), tests: (lab.tests || []).map(explainTest) });
