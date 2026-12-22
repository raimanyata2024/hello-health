// The doctor writes a prescription: medicines for a new patient or a changed list for an existing one, and exercises added or taken out.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.mjs';
import { routine, planWorks, LIBRARY } from '../lib/exercises.js';

let s; let id; let t;
const fam = '555555'; const doc = '777777';
before(async () => {
  s = await startServer();
  id = (await s.call('/api/elders', { pin: fam, method: 'POST', body: { name: 'Rx Amma' } })).body.id;
  t = new URL((await s.call(`/api/state?elder=${id}`, { pin: fam })).body.elder.links.elder, 'http://x').searchParams.get('t');
});
after(async () => { await s.stop(); s.cleanup(); });

test('a plan takes movements out and puts others in, and keeps the breathing', () => {
  const base = routine('seated', 2);
  const mid = base.filter((x) => x.seconds === 80).map((x) => x.id);
  const out = routine('seated', 2, { remove: [mid[0]], add: ['twist'] });
  assert.ok(!out.some((x) => x.id === mid[0]), 'removed one is gone');
  assert.ok(out.some((x) => x.id === 'twist'));
  assert.equal(out[0].id, 'breathe-in'); assert.equal(out.at(-1).id, 'breathe-out');
  assert.deepEqual(routine('seated', 2, { add: ['not-a-real-one'], remove: ['../x'] }).map((x) => x.id), base.map((x) => x.id), 'made-up names are ignored');
  assert.equal(routine('seated', 2).length, 8, 'the usual routine is unchanged');
  assert.equal(planWorks('seated', { remove: LIBRARY.map((x) => x.id) }), false, 'a plan may not remove every movement');
});

test('only the doctor changes the exercise plan; the elder screen gets it', async () => {
  const body = { level: 'seated', remove: ['arms-up', 'shoulder', 'march-seated'], add: ['sit-stand'] };
  assert.equal((await s.call(`/api/elders/${id}/exercise-plan`, { pin: fam, method: 'PUT', body })).status, 401, 'the family cannot');
  const put = await s.call(`/api/elders/${id}/exercise-plan`, { pin: doc, method: 'PUT', body });
  assert.equal(put.status, 200);
  const get = (await s.call(`/api/elders/${id}/exercise-plan`, { pin: fam })).body;
  assert.deepEqual(get.plan.add, ['sit-stand']); assert.equal(get.library.length, LIBRARY.length);
  assert.ok(!get.today.some((x) => x.id === 'arms-up'));
  const home = (await s.call(`/api/elder/${id}/home?t=${t}`)).body;
  assert.deepEqual(home.exercisePlan.add, ['sit-stand']);
  const r = (await s.call(`/api/exercises?level=seated&lang=en&add=sit-stand&remove=arms-up,junk`)).body;
  assert.ok(r.steps.some((x) => x.id === 'sit-stand') && !r.steps.some((x) => x.id === 'arms-up'));
});

test('a plan that leaves no movement is refused', async () => {
  const all = LIBRARY.map((x) => x.id);
  const bad = await s.call(`/api/elders/${id}/exercise-plan`, { pin: doc, method: 'PUT', body: { level: 'seated', remove: all } });
  assert.equal(bad.status, 400);
});

test('a new patient gets a first prescription, an existing one is updated, and the log says which', async () => {
  let st = (await s.call(`/api/state?elder=${id}`, { pin: doc })).body;
  assert.equal(st.elder.meds.length, 0, 'new patient has no medicines');
  const first = [{ name: 'Metformin 500', dose: '1 tablet', times: ['09:00', '21:00'], purpose: 'sugar के लिए' }];
  assert.equal((await s.call(`/api/elders/${id}/schedule`, { pin: doc, method: 'PUT', body: { meds: first } })).status, 200);
  const next = [{ ...first[0], dose: '2 tablets' }, { name: 'Amlodipine 5', times: ['09:00'], purpose: 'BP के लिए' }];
  await s.call(`/api/elders/${id}/schedule`, { pin: doc, method: 'PUT', body: { meds: next } });
  st = (await s.call(`/api/state?elder=${id}`, { pin: doc })).body;
  assert.equal(st.elder.meds.length, 2);
  assert.ok(st.elder.medLog.some((l) => l.action === 'changed' && l.name === 'Metformin 500'));
  assert.ok(st.elder.medLog.some((l) => l.action === 'added' && l.name === 'Amlodipine 5'));
});

test('the prescription page is wired up', async () => {
  const html = (await s.call('/doctor.html')).body;
  assert.match(html, /data-tab="rx"/); assert.match(html, /id="tab-rx"/); assert.match(html, /src="figure.js"/);
});
