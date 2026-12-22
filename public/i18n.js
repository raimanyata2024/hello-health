// The languages the screens speak, and a way to look up a sentence in each. Hindi and English are written next to the code
// that uses them (the first two arguments of t); the five newer languages (Bengali, Marathi, Telugu, Tamil, Gujarati) live in
// public/i18n/<code>.js and are found by the English sentence. A missing sentence shows in English, never blank.
// The same list is in lib/langs.js (tests/langs.test.mjs keeps the two in step).
const I18N = (() => {
  const langs = [
    { code: 'hi', name: 'Hindi', native: 'हिन्दी', bcp: 'hi-IN' },
    { code: 'en', name: 'English', native: 'English', bcp: 'en-IN' },
    { code: 'bn', name: 'Bengali', native: 'বাংলা', bcp: 'bn-IN' },
    { code: 'mr', name: 'Marathi', native: 'मराठी', bcp: 'mr-IN' },
    { code: 'te', name: 'Telugu', native: 'తెలుగు', bcp: 'te-IN' },
    { code: 'ta', name: 'Tamil', native: 'தமிழ்', bcp: 'ta-IN' },
    { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', bcp: 'gu-IN' },
  ];
  const codes = langs.map((l) => l.code);
  const tr = {}; // tr[code][English sentence] = sentence in that language
  const data = {}; // data[code] = { cheers, ex, coach, coachUi, flag, ... }: the bigger pieces, in the same shape as the English ones
  const isLang = (l) => codes.includes(l);
  const norm = (l) => (isLang(l) ? l : 'hi');
  const bcp = (l) => (langs.find((x) => x.code === l) || langs[1]).bcp;
  // Sentences with numbers ("5 of 7 medicines taken") are looked up with "#" for each number and filled back in.
  const fillNums = (s, nums) => { let i = 0; return s.replace(/#/g, () => nums[i++] ?? ''); };
  function t(lang, hi, en) {
    if (lang === 'hi') return hi;
    const d = tr[lang];
    if (lang === 'en' || !d) return en;
    if (d[en] != null) return d[en];
    const nums = String(en).match(/\d+/g);
    const key = String(en).replace(/\d+/g, '#');
    return nums && d[key] != null ? fillNums(d[key], nums) : en;
  }
  // A sentence with names in it: "This is {0}." with the names given after.
  function tf(lang, hi, en, ...v) {
    const tpl = lang === 'hi' ? hi : lang === 'en' ? en : tr[lang]?.[en] ?? en;
    return String(tpl).replace(/\{(\d+)\}/g, (_, i) => v[i] ?? '');
  }
  // An object the server sends, one entry per language: { hi, en, bn, ... }.
  const pick = (obj, lang) => (obj && (obj[lang] ?? obj.en)) || '';
  // A big piece (cheers, exercise words, camera words) for a language, in English when that language has none.
  const part = (name, lang, fallbackTable) => data[lang]?.[name] ?? (fallbackTable && fallbackTable[lang]) ?? fallbackTable?.en;
  return { langs, codes, tr, data, isLang, norm, bcp, t, tf, pick, part };
})();
