// The languages Hello Health! speaks. Hindi and English came first; Bengali, Marathi, Telugu, Tamil and Gujarati are the next
// most spoken first languages in India (Census 2011), so together the seven cover most older people in the country.
//
// Everything the elder hears or reads is looked up by language code. A missing sentence falls back to English, never to a blank.
// The browser side has its own short list in public/langs.js (tests/langs.test.mjs keeps the two in step).

// The phone voices are Twilio <Say> voices. Bengali, Gujarati and Telugu are in Twilio's published list; Marathi and Tamil voice
// names are NOT confirmed there. Make one test call in each language before relying on it, and set VOICE_MR / VOICE_TA in .env
// if Twilio names them differently.
export const LANGS = {
  hi: { name: 'Hindi', native: 'हिन्दी', bcp: 'hi-IN', voice: 'Polly.Kajal-Neural', voiceEnv: 'VOICE_HI' },
  en: { name: 'English', native: 'English', bcp: 'en-IN', voice: 'Polly.Kajal-Neural', voiceEnv: 'VOICE_EN' },
  bn: { name: 'Bengali', native: 'বাংলা', bcp: 'bn-IN', voice: 'Google.bn-IN-Standard-A', voiceEnv: 'VOICE_BN' },
  mr: { name: 'Marathi', native: 'मराठी', bcp: 'mr-IN', voice: 'Google.mr-IN-Standard-A', voiceEnv: 'VOICE_MR' },
  te: { name: 'Telugu', native: 'తెలుగు', bcp: 'te-IN', voice: 'Google.te-IN-Standard-C', voiceEnv: 'VOICE_TE' },
  ta: { name: 'Tamil', native: 'தமிழ்', bcp: 'ta-IN', voice: 'Google.ta-IN-Standard-A', voiceEnv: 'VOICE_TA' },
  gu: { name: 'Gujarati', native: 'ગુજરાતી', bcp: 'gu-IN', voice: 'Google.gu-IN-Standard-A', voiceEnv: 'VOICE_GU' },
};

export const LANG_CODES = Object.keys(LANGS);
export const NEW_LANGS = ['bn', 'mr', 'te', 'ta', 'gu'];

// Any unknown value becomes Hindi, the app's long-standing default.
export const normLang = (l) => (Object.hasOwn(LANGS, l) ? l : 'hi');
export const isLang = (l) => Object.hasOwn(LANGS, l);
export const langName = (l) => LANGS[normLang(l)].name;

// What the phone call uses: Twilio's speech-recognition language, and the voice that reads the sentence aloud.
export const phoneVoice = (l) => {
  const g = LANGS[normLang(l)];
  return { twilioLang: g.bcp, voice: process.env[g.voiceEnv] || g.voice };
};

// A table of { hi, en, bn, ... } -> the right one, falling back to English.
export const pick = (table, l) => table?.[normLang(l)] ?? table?.en ?? '';
