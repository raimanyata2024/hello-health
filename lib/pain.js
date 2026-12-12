// Where it hurts. Used by the body picture in the elder app and to place a pain mentioned in a call.

export const REGIONS = [
  { id: 'head', hi: 'सिर', en: 'Head', re: /head|sir\b|सिर/i },
  { id: 'neck', hi: 'गर्दन / कंधा', en: 'Neck / shoulder', re: /neck|shoulder|gardan|kandha|गर्दन|कंधा|कन्धा/i },
  { id: 'chest', hi: 'छाती', en: 'Chest', re: /chest|seena|chhati|सीना|सीने|छाती/i },
  { id: 'stomach', hi: 'पेट', en: 'Stomach', re: /stomach|belly|pet\b|पेट/i },
  { id: 'back', hi: 'कमर / पीठ', en: 'Back', re: /back|kamar|peeth|कमर|पीठ/i },
  { id: 'arm', hi: 'हाथ', en: 'Arm / hand', re: /\barm\b|hand|haath|hath|हाथ|बाँह|बाह/i },
  { id: 'knee', hi: 'घुटना', en: 'Knee', re: /knee|ghutn|घुटन|घुटने/i },
  { id: 'leg', hi: 'पैर', en: 'Leg / foot', re: /\bleg\b|foot|feet|pair\b|pao|पैर|पाँव|टाँग|टांग/i },
];

export const regionOf = (id) => REGIONS.find((r) => r.id === id) || null;
export const regionFrom = (text) => REGIONS.find((r) => r.re.test(String(text))) || null;
