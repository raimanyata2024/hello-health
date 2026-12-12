// The fixed sentences the exercise screen says (see public/exercise.js): the only text that is safe to ship as audio.
import fs from 'node:fs';
import { routine, SAFETY } from '../lib/exercises.js';

export function fixedLines() {
  const src = fs.readFileSync(new URL('../public/exercise.js', import.meta.url), 'utf8');
  const X = new Function(`${src.match(/const EX_TEXT = \{[\s\S]*?\n\};/)[0]}; return EX_TEXT;`)();
  const CHEERS = new Function(`${src.match(/const CHEERS = \{[\s\S]*?\n\};/)[0]}; return CHEERS;`)();

  const jobs = [];
  const add = (text, lang) => { if (text && !jobs.some((j) => j.text === text && j.lang === lang)) jobs.push({ text, lang }); };
  for (const lang of ['hi', 'en']) {
    add(SAFETY[lang], lang);
    CHEERS[lang].forEach((c) => add(c, lang));
    add(X[lang].done, lang); add(X[lang].ok, lang); add(X[lang].okTired, lang);
    for (const level of ['seated', 'standing']) {
      for (let day = 0; day < 7; day++) {
        for (const e of routine(level, day)) {
          add(`${e.name[lang]}. ${e.steps[lang][0]}`, lang);
          e.steps[lang].slice(1).forEach((l) => add(l, lang));
        }
      }
    }
  }

  return jobs;
}
