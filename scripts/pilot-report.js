// Prints the numbers a pilot would be judged on, from real (non-sample) people only.
// Run: node scripts/pilot-report.js   (add --json for a machine-readable copy)
import { db, callsOf } from '../lib/store.js';
import { computeStats } from '../lib/stats.js';

const real = db.elders.filter((e) => !e.demo);
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
const out = { people: real.length, withConsent: real.filter((e) => e.consent).length, perPerson: [], totals: {} };
let phone = 0; let answered = 0; let taken = 0; let doses = 0; let urgent = 0;

for (const e of real) {
  const calls = callsOf(e).filter((c) => c.mode === 'phone' && c.attempt === 1);
  const ok = calls.filter((c) => c.status !== 'no_answer' && c.status !== 'failed');
  const st = computeStats(e, callsOf(e));
  const alerts = db.alerts.filter((a) => a.elderId === e.id && a.severity === 'urgent').length;
  phone += calls.length; answered += ok.length; taken += st.taken; doses += st.total; urgent += alerts;
  out.perPerson.push({ name: e.name, firstCalls: calls.length, answered: ok.length, adherenceWeek: st.adherence, urgentAlerts: alerts, consent: e.consent });
}
const fb = db.feedback.filter((f) => !f.demo);
out.totals = {
  firstCalls: phone, answerRate: pct(answered, phone), doseAdherence: pct(taken, doses), urgentAlerts: urgent,
  feedbackCount: fb.length, feedbackAverage: fb.length ? +(fb.reduce((n, f) => n + f.rating, 0) / fb.length).toFixed(2) : null,
};

if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2));
else if (!real.length) console.log('No real people yet. Add one, record consent, and run the pilot in PILOT.md. Sample people are never counted here.');
else {
  console.log(`Real people: ${out.people} (${out.withConsent} with recorded consent)`);
  console.log(`First calls of each time: ${phone}, answered: ${out.totals.answerRate}`);
  console.log(`Doses taken this week: ${out.totals.doseAdherence}`);
  console.log(`Urgent alerts raised: ${urgent}`);
  console.log(`Feedback: ${fb.length ? `${out.totals.feedbackAverage} / 5 from ${fb.length} rating(s)` : 'none yet'}`);
  for (const p of out.perPerson) console.log(` - ${p.name}: ${p.answered}/${p.firstCalls} calls answered, adherence ${p.adherenceWeek ?? 'n/a'}%`);
}
process.exit(0);
