// One record, three views. Signs in as the doctor, the family and each patient (demo accounts)
// and checks that they agree on medicines, reports, the next appointment and instructions.
// Usage: BASE=http://localhost:3000 node scripts/check-views.js   (exits 1 on any mismatch)
const BASE = process.env.BASE || 'http://localhost:3000';

const call = async (path, { pin, method = 'GET', body, headers = {} } = {}) => {
  const res = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(pin ? { 'x-app-pin': pin } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json.error || ''}`);
  return json;
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let problems = 0;
const bad = (who, what, a, b) => { problems += 1; console.log(`  MISMATCH ${who}: ${what}\n    doctor: ${JSON.stringify(a)}\n    other:  ${JSON.stringify(b)}`); };

const doctor = (await call('/api/demo-login', { method: 'POST', body: { role: 'doctor' } })).pin;
const family = (await call('/api/demo-login', { method: 'POST', body: { role: 'family' } })).pin;
const people = (await call('/api/state', { pin: doctor })).elders.filter((e) => e.demo);

for (const p of people) {
  const D = await call(`/api/state?elder=${p.id}`, { pin: doctor });
  const F = await call(`/api/state?elder=${p.id}`, { pin: family });
  const token = new URL(F.elder.links.elder, BASE).searchParams.get('t');
  const H = await call(`/api/elder/${p.id}/home?t=${token}`);
  const who = D.elder.name;
  console.log(who);

  // medicines: name, dose, times, purpose
  const meds = (e) => e.map((m) => [m.name, m.dose, m.times, m.purpose || '']);
  if (!same(meds(D.elder.meds), meds(F.elder.meds))) bad(who, 'medicines (family)', meds(D.elder.meds), meds(F.elder.meds));
  if (!same(meds(D.elder.meds), meds(H.meds))) bad(who, 'medicines (patient)', meds(D.elder.meds), meds(H.meds));

  // reports: doctor and family see the same confirmed ones; the patient sees only confirmed ones, same values
  const conf = (labs) => labs.filter((l) => l.status === 'confirmed').map((l) => [l.id, l.date, l.tests.map((t) => [t.name, t.value])]);
  if (!same(conf(D.labs), conf(F.labs))) bad(who, 'confirmed reports (family)', conf(D.labs), conf(F.labs));
  if (!same(conf(D.labs), conf(H.labs))) bad(who, 'confirmed reports (patient)', conf(D.labs), conf(H.labs));
  if (H.labs.some((l) => l.status !== 'confirmed')) bad(who, 'patient sees an unconfirmed report', [], H.labs.filter((l) => l.status !== 'confirmed').map((l) => l.id));
  const pend = (S) => (S.pendingLabs || []).map((l) => l.id);
  if (JSON.stringify(H).includes('"image"')) bad(who, 'patient payload leaks a scan file name', 'none', 'image');
  if (!same(pend(D), pend(F))) bad(who, 'waiting reports', pend(D), pend(F));

  // next appointment, with date and time
  const next = (f) => (f ? [f.what, f.date, f.time || '', f.type || 'visit'] : null);
  const dn = next(D.stats.followups[0]);
  if (!same(dn, next(F.stats.followups[0]))) bad(who, 'next appointment (family)', dn, next(F.stats.followups[0]));
  if (!same(dn, next(H.followups[0]))) bad(who, 'next appointment (patient)', dn, next(H.followups[0]));

  // active instructions (the patient sees the latest five)
  const act = (e) => e.instructions.filter((i) => i.status === 'active').map((i) => i.text);
  if (!same(act(D.elder), act(F.elder))) bad(who, 'instructions (family)', act(D.elder), act(F.elder));
  if (!same(act(D.elder).slice(-5), H.instructions.map((i) => i.text))) bad(who, 'instructions (patient)', act(D.elder).slice(-5), H.instructions.map((i) => i.text));

  // the doctor's latest note
  const note = (e) => e.notes.at(-1)?.text || null;
  if (!same(note(D.elder), note(F.elder))) bad(who, 'latest doctor note (family)', note(D.elder), note(F.elder));
  if (note(D.elder) !== (H.note?.text || null)) bad(who, 'latest doctor note (patient)', note(D.elder), H.note?.text || null);

  // privacy: the doctor never receives call transcripts
  if (D.calls?.length) bad(who, 'doctor payload contains calls', 0, D.calls.length);
}
console.log(problems ? `\n${problems} mismatch(es)` : `\nAll ${people.length} people match across doctor, family and patient.`);
process.exit(problems ? 1 : 0);
