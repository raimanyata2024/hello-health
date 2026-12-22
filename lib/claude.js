import { normLang, langName } from './langs.js';
import { P } from './i18n/index.js';
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

// Claude if its key is set, otherwise Gemini (free tier), otherwise none.
export const provider = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.GEMINI_API_KEY ? 'gemini' : null);
export const aiReady = () => provider() !== null;

async function askClaude({ system, text, image, schema, timeout }) {
  const client = new Anthropic({ timeout, maxRetries: 1 });
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } });
  content.push({ type: 'text', text });
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
  });
  if (res.stop_reason !== 'end_turn') throw new Error(`Claude stopped early: ${res.stop_reason}`);
  return JSON.parse(res.content.find((b) => b.type === 'text').text);
}

async function askGemini({ system, text, image, schema, timeout }) {
  const parts = [];
  if (image) parts.push({ inline_data: { mime_type: image.mediaType, data: image.data } });
  parts.push({ text });
  const send = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      }),
      signal: AbortSignal.timeout(timeout),
    });
  let res = await send();
  // The free tier sometimes says "high demand" (503) or "slow down" (429): try once more.
  if ((res.status === 503 || res.status === 429) && timeout >= 6000) {
    await new Promise((r) => setTimeout(r, 500));
    res = await send();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${data.error?.message || 'request failed'}`);
  const candidate = data.candidates?.[0];
  const out = candidate?.content?.parts?.map((p) => p.text || '').join('');
  if (!out) throw new Error(`Gemini returned nothing (${candidate?.finishReason || data.promptFeedback?.blockReason || 'unknown'})`);
  return JSON.parse(out);
}

const askJson = (args) => (provider() === 'claude' ? askClaude(args) : askGemini(args));

const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: 'string' };

const PRESCRIPTION_SCHEMA = obj({
  medicines: {
    type: 'array',
    items: obj({
      name: str,
      dose: str,
      times: { type: 'array', items: str },
      food: { type: 'string', enum: ['before_food', 'after_food', 'with_food', 'any'] },
      days: { type: 'integer' },
      looks: str,
      salt: str,
      unsure: str,
    }),
  },
});

export async function parsePrescription(buffer, mediaType) {
  const out = await askJson({
    timeout: 90_000,
    schema: PRESCRIPTION_SCHEMA,
    system: `You transcribe medical prescriptions into a dose schedule that a family member will check before it is used.
Only write what is on the prescription. Never invent a medicine or a strength.
name: medicine and strength, without a leading "Tab" or "Cap" (e.g. "Metformin 500 mg"). dose: how much to take each time in plain words, e.g. "1 tablet" or "5 ml"; never write a pattern like 1-0-1 here.
times: 24h "HH:MM". Map OD to ["09:00"], BD or 1-0-1 to ["09:00","21:00"], TDS or 1-1-1 to ["09:00","14:00","21:00"], HS to ["21:00"].
days: duration, or 0 if not written. looks: pill appearance only if written, else "".
salt: the generic (salt) name in lowercase without strength, e.g. "metformin", only if you are sure, else "".
unsure: say what was hard to read or ambiguous (including "as needed" medicines, which get no times), else "".
If the image is not a prescription, return an empty list.`,
    image: { mediaType, data: buffer.toString('base64') },
    text: 'Extract the dose schedule.',
  });
  return out.medicines;
}

const REPLY_SCHEMA = obj({
  status: { type: 'string', enum: ['taken', 'not_yet', 'missed', 'confused'] },
  symptoms: { type: 'array', items: str },
  severity: { type: 'string', enum: ['none', 'mild', 'urgent'] },
  mood: { type: 'integer' },
  sleep: { type: 'string', enum: ['good', 'poor', 'unknown'] },
  lonely: { type: 'boolean' },
  distress: { type: 'boolean' },
});

// Safety net that runs with or without AI.
// Words that mean "get help now" in English, Hindi and Hinglish: chest, breath, fainting, bleeding, a fall, stroke signs
// (face, arm or speech), a racing heart, very low sugar. It leans towards raising an alarm: a false alarm costs a phone call.
export const URGENT = new RegExp([
  'chest (pain|pressure|feels? (tight|heavy)|(is |was )?(tight|heavy))|pain in (my )?chest|heart (pain|attack)|breath|choking|faint|unconscious|collaps|bleeding|blood (in|from)|vomiting blood',
  'stroke|paraly|face (is )?(drooping|crooked|numb)|slurr|cannot (speak|talk|move|stand|see)|can\'?t (speak|talk|move|stand|see)|(arm|leg|hand) (is )?(numb|weak|not working)',
  'fell|fallen|\\bfall\\b|ran out of (insulin|medicine)|sugar (is )?(very )?low|shaking|sweating a lot|heart (is )?racing|palpitation',
  '(haath|hath|pair|paon|taang|chehra|munh|muh).{0,14}(kaam nahi|sunn|tedha|tedhi)|seene|seena|saans|sans nahi|dam ghut|behosh|chakkar se gir|gir (gaya|gayi|gai)|khoon|laqwa|lakwa|bol nahi|dil (ghabra|tez|mein dard)|ghabrahat bahut',
  'सीने|सीना|छाती|साँस|सांस|दम घुट|बेहोश|खून|गिर (गया|गई|गयी|गए)|लकवा|बोल नहीं|मुँह टेढ़ा|मुंह टेढ़ा|हाथ.{0,6}(काम नहीं|सुन्न)|पैर.{0,6}(काम नहीं|सुन्न)|दिल.{0,6}(घबरा|तेज़|तेज|में दर्द)|चक्कर से गिर|पसीना.{0,8}(बहुत|आ रहा)',
  // Bengali, Marathi, Telugu, Tamil, Gujarati: chest, breath, fainting, bleeding, a fall, stroke signs
  'বুকে ব্যথা|বুক ব্যথা|বুক ধড়ফড়|শ্বাস কষ্ট|শ্বাস নিতে পারছি না|দম বন্ধ|অজ্ঞান|রক্ত|পড়ে গেছি|পড়ে গিয়ে|প্যারালাইসিস|কথা বলতে পারছি না',
  'छातीत (दुखत|वेदना)|छातीत कळ|श्वास (घेता येत नाही|कोंडतो)|दम (लागतो|कोंडतो)|बेशुद्ध|रक्त|पडलो|पडले|पडून|अर्धांगवायू|बोलता येत नाही',
  'ఛాతీ(లో)? నొప్పి|ఊపిరి (ఆడటం లేదు|తీసుకోలేక|ఆడట్లేదు)|స్పృహ తప్ప|రక్తం|పడిపోయ|పక్షవాతం|మాట్లాడలేక|గుండె (దడ|నొప్పి)',
  'நெஞ்சு வலி|நெஞ்சில் வலி|மூச்சு (விட முடியவில்லை|திணறல்)|மயக்கம் (போட்டு|ஆகி)|ரத்தம்|கீழே விழுந்|பக்கவாதம்|பேச முடியவில்லை|படபடப்பு',
  'છાતીમાં (દુખાવો|દુખે)|શ્વાસ (લઈ શકતો નથી|લઈ શકતી નથી|ચડે)|બેભાન|લોહી|પડી ગય|લકવો|બોલી શકતો નથી|બોલી શકતી નથી|હૃદય (ધડક|દુખે)'
].join('|'), 'i');

const SYMPTOMS = [
  ['dizziness', /dizz|chakkar|चक्कर|মাথা ঘোরে|తల తిరుగ|தலை சுற்று|ચક્કર/i],
  ['nausea or vomiting', /nause|vomit|ulti|उल्टी|मतली|जी मिचल|বমি|उलटी|వాంతి|வாந்தி|ઉલટી/i],
  ['headache', /headache|sir ?dard|सिर ?दर्द|सिर में दर्द/i],
  ['fever', /fever|bukhar|बुखार|জ্বর|ताप|జ్వరం|காய்ச்சல்|તાવ/i],
  ['weakness', /weak|kamzor|कमज़ोर|कमजोर|थकान/i],
  ['feeling unwell', /not (feeling )?well|unwell|ठीक नहीं|तबीयत (ठीक नहीं|खराब)|tabiyat (theek nahi|kharab)/i],
  ['pain', /pain|dard|दर्द|ব্যথা|दुखत|నొప్పి|வலி|દુખાવો|દુખે/i],
  ['breathing difficulty', /breath|saans|साँस|सांस|শ্বাস|श्वास|ఊపిరి|மூச்சு|શ્વાસ/i],
];

// Said out loud, these need a person now: worry for their life, or for their mind.
export const SELF_HARM = /মরে যেতে চাই|বাঁচতে (ইচ্ছে করে না|চাই না)|আত্মহত্যা|मरावंसं वाटतं|मरून जावंसं|जगावंसं वाटत नाही|जगायचं नाही|आत्महत्या|చచ్చిపోవాలని|చనిపోవాలని|బతకాలని లేదు|బ్రతకాలని లేదు|ఆత్మహత్య|சாக வேண்டும்|சாகணும்|வாழ (பிடிக்கவில்லை|விருப்பமில்லை)|தற்கொலை|મરી જવું છે|મરી જવાનું મન|જીવવાનું મન નથી|જીવવું નથી|આત્મહત્યા|want to die|kill myself|better off dead|no reason to live|mar jaun|mar jaaun|jeene ka koi (matlab|fayda)|मर जाऊं|मर जाऊँ|मर जाना|जीने का कोई (मतलब|फायदा)|don'?t want to live|end my life|suicide|jeena nahi|marna chahta|marna chahti|मरना चाह|जीने का मन नहीं|जीना नहीं चाह|आत्महत्या|ज़िंदगी ख़त्म|जिंदगी खत्म/i;
const LONELY = /একা (লাগে|লাগছে)|একাকী|কেউ (আসে না|খোঁজ নেয় না)|एकटं|एकटी|एकटा|कोणी येत नाही|ఒంటరి|ఎవరూ రారు|தனிமை|தனியாக|யாரும் வருவதில்லை|એકલું|એકલતા|કોઈ આવતું નથી|lonely|alone|akel|nobody (calls|visits|cares)|miss (my|the) (family|son|daughter|children)|अकेल|कोई नहीं (आता|पूछता)|कोई पूछता नहीं|याद आती/i;
const LOW = /মন খারাপ|কান্না|কাঁদ|হতাশ|रडू|निराश|బాధ|ఏడ్చ|ఏడుపు|నిరాశ|சோகம்|அழுகை|விரக்தி|ઉદાસ|રડ|નિરાશ|sad|cry|crying|depress|hopeless|udaas|ro (rahi|raha)|उदास|रोना|रो रही|रो रहा|निराश|घबराहट|dar lag/i;
const GOOD = /ভালো আছি|ঠিক আছি|बरं आहे|बरा आहे|बरी आहे|బాగున్నాను|బాగుంది|நன்றாக இருக்கிறேன்|நலமாக|સારું છે|સારો છું|સારી છું|મજામાં|fine|good|well|great|happy|theek hoon|achha|accha|ठीक हूँ|ठीक हूं|अच्छ|बढ़िया|मज़े/i;
const BAD = /ভালো (না|নেই)|খারাপ|দুর্বল|ব্যথা|बरं नाही|बरा नाही|वाईट|अशक्त|दुखतं|బాగోలేదు|బాగాలేదు|నీరసం|నొప్పి|சரியில்லை|நன்றாக இல்லை|சோர்வு|வலி|સારું નથી|ખરાબ|અશક્ત|દુખાવો|not (feeling )?well|bad|poor|unwell|tired|weak|kharab|ठीक नहीं|खराब|ख़राब|कमज़ोर|थकान|दर्द|dard/i;

// Yes, no and "later" in the newer languages (no \b: it does not work with these scripts).
const word = (alts) => new RegExp(`(^|[\\s.,!?।])(${alts})(?=$|[\\s.,!?।])`);
const NEW_LATER = /একটু পরে|এখনও না|পরে খাব|अजून नाही|थोड्या वेळाने|नंतर घेतो|नंतर घेते|ఇంకా లేదు|కాసేపట్లో|తర్వాత వేసుకుంటా|இன்னும் இல்லை|கொஞ்ச நேரம்|பிறகு சாப்பிடுகிறேன்|હજી નથી|થોડી વારમાં|પછી લઈશ/;
const NEW_NO = new RegExp(`${word('না|নাই|নয়|नाही|नको|లేదు|కాదు|இல்லை|இல்ல|ના|નથી').source}|খাইনি|খাওয়া হয়নি|ভুলে গেছি|घेतलं नाही|विसरलो|विसरले|వేసుకోలేదు|మర్చిపోయ|சாப்பிடவில்லை|மறந்து|લીધી નથી|ભૂલી ગ`);
const NEW_YES = new RegExp(`${word('হ্যাঁ|হাঁ|জি|हो|होय|అవును|అవునండి|ஆம்|ஆமா|ஆமாம்|હા|હાં').source}|খেয়েছি|খেয়ে নিয়েছি|घेतलं|घेतली|वేసుకున్నా|వేసుకున్నాను|అయింది|சாப்பிட்டேன்|சாப்பிட்டாச்சு|લીધી|લઈ લીધી|થઈ ગઈ`);

function moodWords(t) {
  const distress = SELF_HARM.test(t) || LOW.test(t);
  const lonely = LONELY.test(t);
  let mood = 3;
  if (GOOD.test(t) && !BAD.test(t)) mood = 4;
  if (BAD.test(t)) mood = 2;
  if (distress) mood = 1;
  else if (lonely) mood = Math.min(mood, 2);
  const sleep = /sleep|so (nahi|ya)|नींद|neend|सो/i.test(t) ? (/not sleep|couldn'?t sleep|neend nahi|नींद नहीं|नींद नही|नींद ठीक नहीं|poor|बुरी/i.test(t) ? 'poor' : /slept well|good sleep|neend achhi|नींद अच्छी|अच्छी नींद|आराम से सोई|आराम से सोया/i.test(t) ? 'good' : 'unknown') : 'unknown';
  return { mood, sleep, lonely, distress };
}

// Used only when there is no API key or the API fails.
function keywordReply(text) {
  const t = text.toLowerCase();
  const symptoms = SYMPTOMS.filter(([, re]) => re.test(t)).map(([n]) => n);
  let status = 'confused';
  if (/not yet|later|abhi nahi|अभी नहीं|बाद में|थोड़ी देर/.test(t) || NEW_LATER.test(t)) status = 'not_yet';
  else if (/\bno\b|not taken|didn'?t|forgot|nahi|नहीं|भूल/.test(t) || NEW_NO.test(t)) status = 'missed';
  else if (/\byes\b|taken|took|le li|kha li|\bhaa?n\b|हाँ|हां|ले ली|खा ली|ले लिया/.test(t) || NEW_YES.test(t)) status = 'taken';
  return { status, symptoms, severity: symptoms.length ? 'mild' : 'none', ...moodWords(t) };
}

export async function classifyReply(said, question, timeout = 9000) {
  let result;
  let source = provider();
  if (aiReady()) {
    try {
      result = await askJson({
        timeout,
        schema: REPLY_SCHEMA,
        system: `You label what an elderly person said during a medicine reminder phone call (Hindi, English, Hinglish, Bengali, Marathi, Telugu, Tamil or Gujarati, from speech-to-text).
status answers "did you take the medicine?": taken; missed (a plain no, did not take it, forgot, skipped, refused or ran out, with no promise to take it later); not_yet (ONLY if they say they will take it soon or later, e.g. "after food", "in a while"); confused (unclear or not about that). A plain "no" is missed, never not_yet.
symptoms: health complaints they mention, as short English words. severity: urgent for chest pain, trouble breathing, fainting, heavy bleeding, stroke signs or a fall with injury; mild for other complaints; else none.
mood: 1 to 5 for how they sound (1 very low or hopeless, 3 unclear or neutral, 5 very good). sleep: good or poor if they say how they slept, else unknown. lonely: true if they say they feel alone or miss people. distress: true for deep sadness, crying, hopelessness or not wanting to live.`,
        text: `Question asked: ${question}\nReply: ${said}`,
      });
    } catch (err) {
      console.error('AI classify failed, using keywords:', err.message);
    }
  }
  if (!result) {
    result = keywordReply(said);
    source = 'keywords';
  }
  result.mood = Math.min(5, Math.max(1, Math.round(Number(result.mood)) || 3));
  result.lonely = Boolean(result.lonely) || LONELY.test(said);
  result.distress = Boolean(result.distress) || SELF_HARM.test(said);
  if (SELF_HARM.test(said)) result.mood = 1;
  if (SELF_HARM.test(said) && result.severity !== 'urgent') {
    result.severity = 'urgent';
    if (!result.symptoms.includes('thoughts of self-harm')) result.symptoms = [...result.symptoms, 'thoughts of self-harm'];
  }
  if (URGENT.test(said) && result.severity !== 'urgent') {
    result.severity = 'urgent';
    if (!result.symptoms.length) result.symptoms = ['possible emergency'];
  }
  return { ...result, source };
}

// ---- Lab reports: read the printed values into a draft. A doctor confirms it before anyone else sees it. ----
const LAB_SCHEMA = obj({
  title: str,
  date: str,
  tests: {
    type: 'array',
    items: obj({ name: str, value: { type: 'number' }, unit: str, low: { type: 'number' }, high: { type: 'number' }, hasRange: { type: 'boolean' }, unsure: str }),
  },
});

export async function parseLab(buffer, mediaType) {
  const out = await askJson({
    timeout: 90_000,
    schema: LAB_SCHEMA,
    system: `You copy the numbers from a medical lab report into a table that a doctor will check before use.
Only write what is printed. Never invent a test, a value or a range. Do not interpret or comment.
title: the report's own title (e.g. "Complete blood count"). date: the report date as YYYY-MM-DD, or "" if not printed.
Each test: name as printed; value as a number (skip tests whose result is text only); unit as printed; low and high from the printed reference range when there is one, and set hasRange true, otherwise low 0, high 0 and hasRange false.
unsure: say what was hard to read, else "". If the image is not a lab report, return an empty list.`,
    image: { mediaType, data: buffer.toString('base64') },
    text: 'Copy the test results.',
  });
  return {
    title: out.title,
    date: /^\d{4}-\d{2}-\d{2}$/.test(out.date) ? out.date : '',
    tests: out.tests.map((t) => ({ name: t.name, value: t.value, unit: t.unit, low: t.hasRange ? t.low : '', high: t.hasRange ? t.high : '', unsure: t.unsure })),
  };
}

// ---- Memories: tidy a spoken answer into a short chapter, keeping the person's own words. ----
export async function tidyMemory(question, answer, lang) {
  if (!aiReady()) return null;
  try {
    const out = await askJson({
      timeout: 20_000,
      schema: obj({ title: str, chapter: str }),
      system: `You help a family keep an elderly person's life story. Turn a short spoken answer into a short chapter of 2 to 4 simple sentences, written in the first person, in ${langName(lang)} (in its own script, as the person said it).
Keep their own words and facts. Never add events, names or details they did not say. Give the chapter a short title.`,
      text: `Question: ${question}\nAnswer: ${answer}`,
    });
    return out;
  } catch (err) {
    console.error('Memory tidy failed:', err.message);
    return null;
  }
}

// ---- Saathi: a short, warm chat for company. Never medical advice. ----
const WARM = {
  hi: ['मैं यहाँ हूँ, आप बताइए। आज दिन कैसा रहा?', 'यह सुनकर अच्छा लगा। और बताइए, कुछ और याद आ रहा है?', 'मैं आपकी बात सुन रही हूँ। आप कैसा महसूस कर रहे हैं?'],
  en: ["I'm here, tell me more. How has your day been?", "That's nice to hear. What else is on your mind?", "I'm listening. How are you feeling?"],
};

// A second lock behind the instructions: a companion reply that sounds like medical advice (doses, starting or stopping a
// medicine, a diagnosis, a cure) is thrown away and replaced with a warm line.
export const looksLikeAdvice = (t) => /\b\d+\s?(mg|ml|mcg|tablets?|pills?|units?)\b|\b(take|stop|skip|increase|reduce|double|start)\b.{0,24}\b(medicine|medicines|tablet|tablets|pill|pills|dose|insulin)\b|\byou (have|probably have|might have|may have) (diabetes|cancer|infection|a heart|high blood|low blood)|\bcure\b|\b(paracetamol|metformin|aspirin|insulin|amlodipine|telmisartan)\b|दवा (बंद|छोड़|बढ़ा|कम)|गोली (बंद|छोड़|बढ़ा|कम)|\d+\s?(मिलीग्राम|एमजी|गोली)|आपको (डायबिटीज|कैंसर|संक्रमण|बीपी) है/i.test(String(t));

export async function companionReply(history, text, lang) {
  const t = String(text || '');
  const hard = SELF_HARM.test(t);
  const low = hard || LOW.test(t) || LONELY.test(t);
  let reply = null;
  if (aiReady() && !hard) {
    try {
      const out = await askJson({
        timeout: 12_000,
        schema: obj({ reply: str }),
        system: `You are Saathi, a warm companion for an elderly person in India. Speak simple ${langName(lang)}${normLang(lang) === 'en' ? '' : ' in its own script'}.
Reply in at most 2 short sentences, kind and unhurried, and end with a gentle question or a kind remark. Talk about daily life, festivals, family, stories, songs, food.
Never give medical, legal or money advice and never name medicines. If they mention a health problem, say you will tell their family and that the doctor can help. If they sound very sad, stay warm and suggest talking to family.`,
        text: `${(history || []).slice(-6).map((h) => `${h.who === 'ai' ? 'Saathi' : 'Elder'}: ${h.text}`).join('\n')}\nElder: ${t}`,
      });
      reply = out.reply;
    } catch (err) {
      console.error('Companion reply failed:', err.message);
    }
  }
  if (reply && looksLikeAdvice(reply)) reply = null;
  if (!reply) {
    const pool = P[lang]?.warm || WARM[normLang(lang)] || WARM.en;
    reply = pool[Math.floor(Math.random() * pool.length)];
  }
  if (hard && P[lang]) reply = P[lang].hard;
  else if (hard) {
    reply = lang === 'hi'
      ? 'आपकी बात मैंने सुनी और मुझे आपकी फ़िक्र है। मैंने आपके परिवार को बता दिया है। कृपया अभी किसी अपने से बात कीजिए। आप चौदह चार एक छह पर भी बात कर सकते हैं, यह मुफ़्त है।'
      : "I heard you, and I am worried about you. I've told your family. Please talk to someone close to you now. You can also call 14416, it is free.";
  }
  return { reply, lonely: LONELY.test(t), distress: hard || LOW.test(t), selfHarm: hard, low };
}

// Cheap safety check for steps that do not use the AI (yes/no questions, games, stories).
export function safetyCheck(text) {
  const selfHarm = SELF_HARM.test(text);
  return { selfHarm, urgent: selfHarm || URGENT.test(text) };
}

export const yesNo = (text) => {
  const t = String(text).toLowerCase();
  if (/\b(no|not|nahi|nahin|nope|never|later)\b|नहीं|नही|बाद में|अभी नहीं/.test(t) || NEW_LATER.test(t) || NEW_NO.test(t)) return 'no';
  if (/\b(yes|yeah|yep|haan|han|haa|ji|sure|done|did|finished)\b|हाँ|हां|जी|हो गई|हो गया|कर ली|कर लिया|है\b|hai\b/.test(t) || NEW_YES.test(t)) return 'yes';
  return 'unclear';
};
