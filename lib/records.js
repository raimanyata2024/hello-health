// Adding records on behalf of the family or doctor. Used by the website and the Telegram bot, so the rules live in one place.
import { save, newId } from './store.js';
import { notify } from './alerts.js';
import { vitalOut } from './stats.js';

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const inside = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

const LABEL = { bp: 'blood pressure', sugar: 'sugar', weight: 'weight' };

export function cleanVital(v) {
  const kind = ['bp', 'sugar', 'weight'].includes(v.kind) ? v.kind : null;
  if (!kind) throw new Error('Choose BP, sugar or weight');
  if (kind === 'bp') {
    const sys = num(v.sys);
    const dia = num(v.dia);
    if (!inside(sys, 50, 300) || !inside(dia, 30, 200) || dia >= sys) throw new Error('Enter BP like 130 and 85 (top number first)');
    return { kind, sys: Math.round(sys), dia: Math.round(dia) };
  }
  const value = num(v.value);
  if (kind === 'sugar') {
    if (!inside(value, 20, 800)) throw new Error('Enter sugar in mg/dL, between 20 and 800');
    return { kind, value: Math.round(value), when: ['fasting', 'after_food', 'random'].includes(v.when) ? v.when : 'random' };
  }
  if (!inside(value, 20, 250)) throw new Error('Enter weight in kg, between 20 and 250');
  return { kind, value: Math.round(value * 10) / 10 };
}

export async function addVital(elder, input, by = 'family') {
  const entry = { id: newId(), at: input.at || new Date().toISOString(), by, ...cleanVital(input) };
  elder.vitals.push(entry);
  elder.vitals = elder.vitals.slice(-500);
  save();
  const out = vitalOut(entry, elder.ranges);
  if (out) {
    const shown = entry.kind === 'bp' ? `${entry.sys}/${entry.dia}` : `${entry.value}${entry.kind === 'sugar' ? ' mg/dL' : ' kg'}`;
    await notify(elder, `📈 Hello Health: ${elder.name}'s ${LABEL[entry.kind]} reading of ${shown} is outside the range that was set. Please check with the doctor.`, { severity: 'high', kind: 'vital' });
  }
  return { entry, out };
}
