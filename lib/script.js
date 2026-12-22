// Everything the caller says, in Hindi, English and (from lib/i18n) Bengali, Marathi, Telugu, Tamil and Gujarati.
// Shared by phone calls and "Talk in browser".
import { P, fill } from './i18n/index.js';
import { phoneVoice } from './langs.js';

const FOOD = {
  hi: { before_food: 'खाना खाने से पहले', after_food: 'खाना खाने के बाद', with_food: 'खाने के साथ', any: '' },
  en: { before_food: 'before food', after_food: 'after food', with_food: 'with food', any: '' },
};

const SLOT = {
  hi: { morning: 'सुबह', afternoon: 'दोपहर', evening: 'शाम', night: 'रात' },
  en: { morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night' },
};

export function slotOf(time) {
  const h = Number(String(time).split(':')[0]);
  if (h < 12) return 'morning';
  if (h < 16) return 'afternoon';
  if (h < 20) return 'evening';
  return 'night';
}

// "1 tablet" read by a Hindi voice sounds odd; say it the way a person would.
const NUM = { 1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार' };
const hindiDose = (d) =>
  String(d)
    .replace(/\b([1-4])\b/g, (_, n) => NUM[n])
    .replace(/tablets?/gi, 'गोली')
    .replace(/capsules?/gi, 'कैप्सूल')
    .replace(/\bml\b/gi, 'एमएल');

const newDose = (L, d) =>
  String(d).replace(/tablets?/gi, L.tablet).replace(/capsules?/gi, L.capsule);

const LOOK_HI = {
  white: 'सफ़ेद', yellow: 'पीली', pink: 'गुलाबी', red: 'लाल', blue: 'नीली', green: 'हरी', orange: 'नारंगी',
  brown: 'भूरी', purple: 'बैंगनी', grey: 'स्लेटी', gray: 'स्लेटी', peach: 'पीच रंग की', cream: 'क्रीम रंग की',
  round: 'गोल', oval: 'अंडाकार', long: 'लंबी', small: 'छोटी', big: 'बड़ी', large: 'बड़ी', tiny: 'छोटी',
  capsule: 'कैप्सूल', 'half-white': 'आधी सफ़ेद',
};
// "white round" -> "सफ़ेद रंग की गोल गोली". Words we do not know (or Hindi typed by the family) pass through.
const SIZE = new Set(['small', 'big', 'large', 'tiny']);
const SHAPE = new Set(['round', 'oval', 'long']);
// These colour words do not change with the noun, so they need "रंग की" in front of the pill.
const FIXED_COLOURS = new Set(['सफ़ेद', 'गुलाबी', 'नारंगी', 'बैंगनी', 'लाल', 'स्लेटी']);

function hindiLooks(looks) {
  const words = String(looks || '').toLowerCase().split(/[\s,]+/).filter((w) => w && w !== 'and' && w !== 'with');
  if (!words.length) return '';
  const size = words.filter((w) => SIZE.has(w)).map((w) => LOOK_HI[w]);
  const shape = words.filter((w) => SHAPE.has(w)).map((w) => LOOK_HI[w]);
  const colours = words.filter((w) => LOOK_HI[w] && !SIZE.has(w) && !SHAPE.has(w)).map((w) => LOOK_HI[w]);
  const other = words.filter((w) => !LOOK_HI[w]);
  let colour = colours.join(' और ');
  if (colours.length && colours.every((c) => FIXED_COLOURS.has(c))) colour += ' रंग की';
  return [...size, colour, ...shape, ...other, 'गोली'].filter(Boolean).join(' ');
}

export const lines = {
  // One call covers every medicine due at the same time. Kept short: older ears, phone line.
  // keys = phone calls only: tell the person they may press a key instead of speaking.
  greet(lang, { name, meds, time, keys }) {
    const L = P[lang];
    if (L) {
      const list = meds
        .map((m) => `${m.name}. ${m.purpose && (lang === 'mr' || !/[\u0900-\u097F]/.test(m.purpose)) ? fill(L.why, { purpose: m.purpose }) + ' ' : ''}${newDose(L, m.dose)}${L.food[m.food] ? ', ' + L.food[m.food] : ''}`)
        .join(L.andJoin);
      return fill(L.greet, { name, slot: L.slot[slotOf(time)], list, keys: keys ? L.kYes : '' });
    }
    const slot = SLOT[lang][slotOf(time)];
    const list = meds
      .map((m) => {
        const food = FOOD[lang][m.food];
        if (lang === 'hi') {
          const looks = m.looks ? `यह ${hindiLooks(m.looks)} है। ` : '';
          const why = m.purpose ? `यह ${m.purpose} है। ` : '';
          return `${m.name}। ${looks}${why}${hindiDose(m.dose)}${food ? ', ' + food : ''}`;
        }
        return `${m.name}. ${m.looks ? `It is the ${m.looks} one. ` : ''}${m.purpose ? `This is ${m.purpose}. ` : ''}${m.dose}${food ? ', ' + food : ''}`;
      })
      .join(lang === 'hi' ? '। और ' : '. And ');
    if (lang === 'hi') {
      return `नमस्ते ${name} जी। ${slot} की दवाई का समय हो गया है। ${list}। क्या आपने दवाई ले ली?${keys ? ' ले ली हो तो एक दबाइए, नहीं ली तो दो।' : ''}`;
    }
    return `Hello ${name}. It's time for your ${slot} medicine. ${list}. Have you taken it?${keys ? ' Press 1 for yes, or 2 for no.' : ''}`;
  },

  ackTook(lang, status) {
    if (P[lang]) return P[lang].took[status];
    const hi = {
      taken: 'बहुत अच्छा! शाबाश।',
      not_yet: 'कोई बात नहीं, अभी ले लीजिए। मैं थोड़ी देर में फिर से याद दिलाऊँगी।',
      missed: 'ठीक है, मैंने आपके परिवार को बता दिया है।',
      confused: 'ठीक है।',
    };
    const en = {
      taken: 'Very good, well done!',
      not_yet: "No problem, please take it now. I'll remind you again in a little while.",
      missed: "Okay, I'll let your family know.",
      confused: 'Okay.',
    };
    return (lang === 'hi' ? hi : en)[status];
  },

  weather(lang, kind) {
    if (P[lang]) return P[lang][kind];
    if (lang === 'hi') {
      return kind === 'hot'
        ? 'आज बहुत गर्मी है। पानी पीते रहिए, दोपहर में बाहर मत जाइए और हल्के कपड़े पहनिए।'
        : 'आज बहुत ठंड है। गरम कपड़े पहनिए, गुनगुना पानी पीजिए और घर के अंदर रहिए।';
    }
    return kind === 'hot'
      ? "It is very hot today. Keep drinking water, don't go out at noon, and wear light clothes."
      : 'It is very cold today. Keep warm, sip warm water and stay indoors.';
  },

  moodAsk(lang, keys) {
    if (P[lang]) return P[lang].mood + (keys ? P[lang].kMood : '');
    return lang === 'hi'
      ? `आज आपकी तबीयत कैसी है? और रात को नींद कैसी आई?${keys ? ' ठीक हों तो एक दबाइए, ठीक नहीं तो दो।' : ''}`
      : `How are you feeling today, and how did you sleep last night?${keys ? ' Press 1 if well, or 2 if not.' : ''}`;
  },

  ackMood(lang, call) {
    if (P[lang]) {
      const L = P[lang];
      if (call.distress) return L.ackDistress;
      if (call.lonely) return L.ackLonely;
      return call.symptoms.length ? L.ackSymptoms : L.ackGood;
    }
    if (call.distress) {
      return lang === 'hi'
        ? 'आपकी बात सुनकर मुझे फ़िक्र हुई। मैंने आपके परिवार को बता दिया है कि वे आपसे बात करें। अपने मन की बात किसी अपने से ज़रूर कहिए।'
        : "I'm concerned to hear that. I've asked your family to talk to you. Please share how you feel with someone close.";
    }
    if (call.lonely) {
      return lang === 'hi'
        ? 'अकेलापन लगना बहुत स्वाभाविक है, और यह सुनकर मुझे बुरा लगा। मैंने आपके परिवार को बता दिया है।'
        : "Feeling lonely is very natural, and I'm sorry to hear it. I've let your family know.";
    }
    if (call.symptoms.length) return lang === 'hi' ? 'ध्यान रखिए, मैं यह बात आपके परिवार को बता दूँगी।' : "Please take care, I'll tell your family about this.";
    return lang === 'hi' ? 'यह सुनकर अच्छा लगा।' : 'Glad to hear that.';
  },

  exerciseAsk(lang, keys) {
    if (P[lang]) return P[lang].exAsk + (keys ? P[lang].kYes : '');
    return lang === 'hi'
      ? `आज की दस मिनट की कसरत हो गई?${keys ? ' हो गई हो तो एक दबाइए, नहीं तो दो।' : ''}`
      : `Have you done today's ten minutes of exercise?${keys ? ' Press 1 for yes, or 2 for no.' : ''}`;
  },

  ackExercise(lang, answer) {
    if (P[lang]) return answer === 'yes' ? P[lang].exYes : P[lang].exNo;
    if (answer === 'yes') return lang === 'hi' ? 'वाह, शाबाश!' : 'Wonderful, well done!';
    return lang === 'hi' ? 'कोई बात नहीं, आज थोड़ी देर ज़रूर कर लीजिए। बस कुर्सी पर बैठे-बैठे भी चलेगा।' : "That's okay, please do a little today. Even seated exercises count.";
  },

  effectAsk(lang, e, keys) {
    if (P[lang]) return fill(P[lang].effect, { medicine: e.medicine, q: e.q[lang] || e.q.en }) + (keys ? P[lang].kYes : '');
    return lang === 'hi'
      ? `${e.medicine} दवाई आपने कुछ दिन पहले ही शुरू की है। ${e.q.hi}${keys ? ' हाँ के लिए एक दबाइए, नहीं के लिए दो।' : ''}`
      : `You started ${e.medicine} only recently. ${e.q.en}${keys ? ' Press 1 for yes, or 2 for no.' : ''}`;
  },

  ackEffect(lang, answer) {
    if (P[lang]) return answer === 'yes' ? P[lang].effYes : P[lang].effNo;
    if (answer === 'yes') return lang === 'hi' ? 'ठीक है, मैंने डॉक्टर और परिवार को बता दिया है। दवाई अपने आप बंद मत कीजिए।' : "Okay, I've told your doctor and family. Please don't stop the medicine on your own.";
    return lang === 'hi' ? 'अच्छी बात है।' : 'Good to hear.';
  },

  memoryAsk(lang, m) {
    if (P[lang]) return P[lang].memIntro + (m[lang] || m.en);
    return (lang === 'hi' ? 'एक बात पूछूँ, यादों की किताब के लिए। ' : 'One thing I would love to ask, for your memory book. ') + m[lang];
  },

  ackMemory(lang) {
    if (P[lang]) return P[lang].memThanks;
    return lang === 'hi' ? 'कितनी सुंदर याद है! मैंने इसे आपकी यादों की किताब में रख लिया है।' : "What a lovely memory! I've saved it in your memory book.";
  },

  followup(lang, f) {
    if (P[lang]) return fill(P[lang].follow, { when: f.daysLeft === 0 ? P[lang].today : P[lang].tomorrow, what: f.what });
    const when = f.daysLeft === 0 ? (lang === 'hi' ? 'आज' : 'today') : lang === 'hi' ? 'कल' : 'tomorrow';
    return lang === 'hi' ? `याद रखिए, ${when} आपका ${f.what} है।` : `Please remember, you have ${f.what} ${when}.`;
  },

  repeatQuestion(lang, keys) {
    if (P[lang]) return P[lang].repeat + (keys ? P[lang].kYes : P[lang].repeatSay);
    return lang === 'hi'
      ? `माफ़ कीजिए, मैं सुन नहीं पाई। क्या आपने दवाई ले ली? ${keys ? 'ले ली हो तो एक दबाइए, नहीं ली तो दो।' : 'हाँ या नहीं बोलिए।'}`
      : `Sorry, I didn't catch that. Have you taken your medicine? ${keys ? 'Press 1 for yes, or 2 for no.' : 'Please say yes or no.'}`;
  },

  sorry(lang) {
    if (P[lang]) return P[lang].sorry;
    return lang === 'hi' ? 'माफ़ कीजिए, मैं सुन नहीं पाई। ' : "Sorry, I didn't catch that. ";
  },

  goodbye(lang, { severity, symptoms, selfHarm, distress }) {
    if (P[lang]) {
      const L = P[lang];
      if (selfHarm) return L.byeSelf;
      if (severity === 'urgent') return L.byeUrgent;
      if (distress) return L.byeDistress;
      return symptoms.length ? L.byeSymptoms : L.bye;
    }
    if (selfHarm) {
      return lang === 'hi'
        ? 'मुझे आपकी बहुत फ़िक्र है। मैंने अभी आपके परिवार को बता दिया है। कृपया किसी अपने के पास जाइए या उन्हें बुलाइए। आप चौदह चार एक छह पर मुफ़्त बात भी कर सकते हैं। ख़तरा लगे तो एक सौ आठ पर कॉल कीजिए।'
        : "I'm very worried about you. I've told your family right now. Please go to someone close or call them. You can also call 14416 for free. If you are in danger, call 108.";
    }
    if (severity === 'urgent') {
      return lang === 'hi'
        ? 'यह ज़रूरी लग रहा है। मैंने अभी आपके परिवार को संदेश भेज दिया है। कृपया तुरंत किसी को पास बुलाइए या एक सौ आठ पर कॉल कीजिए।'
        : "That sounds serious. I've alerted your family right now. Please call someone nearby, or call 108, right now.";
    }
    if (distress) {
      return lang === 'hi'
        ? 'मैं और आपका परिवार आपके साथ हैं। मन भारी हो तो चौदह चार एक छह पर मुफ़्त बात कर सकते हैं। अपना ध्यान रखिए। नमस्ते।'
        : "You are not alone. If your heart feels heavy you can call 14416 for free. Take care. Goodbye.";
    }
    if (symptoms.length) {
      return lang === 'hi'
        ? 'ध्यान रखिए, मैंने यह बात आपके परिवार को बता दी है। आराम कीजिए। धन्यवाद, नमस्ते।'
        : "Please take care, I've shared this with your family. Rest well. Thank you, goodbye.";
    }
    return lang === 'hi' ? 'अपना ध्यान रखिए। धन्यवाद, नमस्ते।' : 'Take care. Thank you, goodbye.';
  },

  noAnswer(lang) {
    if (P[lang]) return P[lang].noAnswer;
    return lang === 'hi' ? 'मुझे आपकी आवाज़ नहीं सुनाई दी। मैं बाद में फिर से कॉल करूँगी। नमस्ते।' : "I couldn't hear you. I'll call again later. Goodbye.";
  },
};

// A key press, turned into the words the person would have said.
export function digitsAsText(lang, step, digit) {
  const yn = { 1: 'हाँ', 2: 'नहीं' };
  const hi = { took: { 1: 'हाँ, मैंने दवाई ले ली', 2: 'नहीं, मैंने दवाई नहीं ली, मैं भूल गई' }, mood: { 1: 'मैं ठीक हूँ', 2: 'मेरी तबीयत ठीक नहीं है' }, effect: yn, exercise: yn };
  const en = { took: { 1: 'Yes, I took it', 2: 'No, I did not take it, I forgot' }, mood: { 1: 'I am fine', 2: 'I am not feeling well' }, effect: { 1: 'Yes', 2: 'No' }, exercise: { 1: 'Yes', 2: 'No' } };
  return (lang === 'hi' ? hi : en)[step]?.[digit] || '';  // the newer languages use the English words: the understanding step reads them all
}

// One entry per language: Twilio's speech-recognition language and the voice that reads the sentence (see lib/langs.js).
export const voices = new Proxy({}, { get: (_, l) => phoneVoice(l) });
