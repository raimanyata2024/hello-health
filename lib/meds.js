// Spots the same medicine, or two of the same kind, on one person's list. It only points this out for the doctor to check.
// It never changes a dose and never says a medicine is wrong.

const CLASSES = [
  ['statin (cholesterol)', /atorvastatin|rosuvastatin|simvastatin|pravastatin/i],
  ['ARB (blood pressure)', /telmisartan|losartan|olmesartan|valsartan|candesartan|irbesartan/i],
  ['ACE inhibitor (blood pressure)', /enalapril|ramipril|lisinopril|perindopril/i],
  ['calcium-channel blocker (blood pressure)', /amlodipine|nifedipine|felodipine|cilnidipine/i],
  ['beta-blocker', /atenolol|metoprolol|bisoprolol|propranolol|carvedilol|nebivolol/i],
  ['sulfonylurea (sugar)', /glimepiride|gliclazide|glipizide/i],
  ['acid reducer (PPI)', /pantoprazole|omeprazole|esomeprazole|rabeprazole|lansoprazole/i],
  ['pain relief (paracetamol)', /paracetamol|acetaminophen|dolo|crocin/i],
];

// "Metformin 500 mg" -> "metformin"
export const saltOf = (m) => String(m.salt || m.name || '').toLowerCase().replace(/\b(tab|cap|tablet|capsule|syp|inj)\b\.?/g, '').replace(/[\d.]+\s*(mg|mcg|g|ml|iu|%)?/g, '').replace(/[^a-z\s+-]/g, '').trim().replace(/\s+/g, ' ');

export function checkDuplicates(meds) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const a = meds[i];
      const b = meds[j];
      const sa = saltOf(a);
      const sb = saltOf(b);
      if (!sa || !sb) continue;
      const key = [a.name, b.name].sort().join('|');
      if (seen.has(key)) continue;
      if (sa === sb) {
        seen.add(key);
        out.push({ type: 'same', names: [a.name, b.name], note: `${a.name} and ${b.name} look like the same medicine. Please confirm with the doctor that both are meant.` });
        continue;
      }
      const ca = CLASSES.find(([, re]) => re.test(sa));
      if (ca && ca[1].test(sb)) {
        seen.add(key);
        out.push({ type: 'class', names: [a.name, b.name], note: `${a.name} and ${b.name} are both ${/^[aeiou]/i.test(ca[0]) || /^(ARB|ACE|NSAID|SSRI|MRI)/i.test(ca[0]) ? 'an' : 'a'} ${ca[0]} medicine. Please confirm with the doctor that both are meant.` });
      }
    }
  }
  return out;
}
