// The server as a user meets it: sign-in, who may do what, the demo fence, and what family writes reaching the doctor.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, day } from './helpers.mjs';

let s; let fam; let doc; let demoFam; let demoDoc; let id;
before(async () => {
  s = await startServer();
  fam = '555555'; doc = '777777';
  demoFam = (await s.call('/api/demo-login', { method: 'POST', body: { role: 'family' } })).body.pin;
  demoDoc = (await s.call('/api/demo-login', { method: 'POST', body: { role: 'doctor' } })).body.pin;
  id = (await s.call('/api/elders', { pin: fam, method: 'POST', body: { name: 'Test Amma' } })).body.id;
});
after(async () => { await s.stop(); s.cleanup(); });

test('health check and public status carry nothing secret', async () => {
  assert.equal((await s.call('/healthz')).status, 200);
  const st = (await s.call('/api/status')).body;
  assert.equal(st.ok, true);
  assert.equal(typeof st.encryptedAtRest, 'boolean');
  assert.ok(!JSON.stringify(st).match(/pin|token|key/i));
});

test('browser protections are on every page', async () => {
  const r = await s.call('/');
  const csp = r.headers.get('content-security-policy');
  // Own scripts only. 'wasm-unsafe-eval' is the one extra: it lets the on-device pose model (WebAssembly) run for the exercise camera.
  assert.match(csp, /script-src 'self'( 'wasm-unsafe-eval')?(;|$)/);
  assert.doesNotMatch(csp.split(';').find((p) => p.includes('script-src')), /'unsafe-inline'|'unsafe-eval'|https?:/);
  assert.equal(r.headers.get('permissions-policy'), 'camera=(self), geolocation=(), microphone=(self)');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('who may do what', async () => {
  assert.equal((await s.call('/api/state')).status, 401); // no sign-in
  assert.equal((await s.call('/api/state', { pin: 'wrong' })).status, 401);
  assert.equal((await s.call('/api/state', { pin: fam })).status, 200);
  assert.equal((await s.call(`/api/elders/${id}/notes`, { pin: fam, method: 'POST', body: { text: 'x' } })).status, 401); // family cannot write doctor notes
  assert.equal((await s.call(`/api/elders/${id}/notes`, { pin: doc, method: 'POST', body: { text: 'Review BP' } })).status, 200);
  assert.equal((await s.call('/api/doctor/today', { pin: fam })).status, 401);
  assert.equal((await s.call('/api/doctor/today', { pin: doc })).status, 200);
});

test('the demo is fenced to sample people and cannot ring a phone', async () => {
  assert.equal((await s.call(`/api/elders/${id}/messages`, { pin: demoFam, method: 'POST', body: { text: 'hi' } })).status, 403);
  assert.equal((await s.call('/api/call-now', { pin: demoFam, method: 'POST', body: {} })).status, 403);
  assert.equal((await s.call('/api/elders', { pin: demoFam, method: 'POST', body: { name: 'Nope' } })).status, 403);
  const list = (await s.call('/api/state', { pin: demoFam })).body.elders;
  assert.equal(list.length, 6);
  assert.ok(list.every((e) => e.demo));
});

test('what the family writes reaches the doctor, and what the doctor writes reaches the family', async () => {
  const ram = (await s.call('/api/state', { pin: demoDoc })).body.elders.find((e) => e.name === 'Savitri Devi').id;
  const f = (p, body, method = 'POST') => s.call(`/api/elders/${ram}/${p}`, { pin: demoFam, method, body });
  assert.equal((await f('messages', { text: 'Dizzy after lunch' })).status, 200);
  assert.equal((await f('questions', { text: 'Can she skip the evening tablet?' })).status, 200);
  assert.equal((await f('vitals', { kind: 'bp', sys: 152, dia: 94 })).status, 200);
  assert.equal((await f('appointments', { what: 'BP review', date: day(4), type: 'review' })).status, 200);
  const today = (await s.call('/api/doctor/today', { pin: demoDoc })).body;
  const mine = today.people.find((p) => p.id === ram);
  const kinds = mine.feed.map((x) => x.kind);
  for (const k of ['message', 'question', 'reading', 'appointment']) assert.ok(kinds.includes(k), `doctor feed is missing ${k}`);
  assert.ok(today.feed.some((x) => x.elderId === ram));
  const st = (await s.call(`/api/state?elder=${ram}`, { pin: demoDoc })).body;
  assert.ok(st.elder.messages.some((m) => m.text === 'Dizzy after lunch'));
  // the other way
  assert.equal((await s.call(`/api/elders/${ram}/messages`, { pin: demoDoc, method: 'POST', body: { text: 'Keep a BP log twice a day' } })).status, 200);
  const back = (await s.call(`/api/state?elder=${ram}`, { pin: demoFam })).body;
  assert.ok(back.elder.messages.some((m) => m.from === 'doctor' && m.text.includes('BP log')));
});

test('a real phone call does not start without recorded consent', async () => {
  await s.call(`/api/elders/${id}/profile`, { pin: fam, method: 'PUT', body: { phone: '+919999999999' } });
  const no = await s.call('/api/call-now', { pin: fam, method: 'POST', body: { elder: id } });
  assert.equal(no.status, 403);
  assert.match(no.body.error, /onsent/);
  assert.equal((await s.call(`/api/elders/${id}/consent`, { pin: fam, method: 'PUT', body: { consent: true, by: 'Her son' } })).status, 200);
  const st = (await s.call(`/api/state?elder=${id}`, { pin: fam })).body.elder;
  assert.equal(st.consent, true);
  const after = await s.call('/api/call-now', { pin: fam, method: 'POST', body: { elder: id } });
  assert.notEqual(after.status, 403); // past the consent gate (it then stops because no phone service is set up here)
});

test('feedback needs 1 to 5 stars', async () => {
  assert.equal((await s.call('/api/feedback', { pin: fam, method: 'POST', body: { rating: 9 } })).status, 400);
  assert.equal((await s.call('/api/feedback', { pin: fam, method: 'POST', body: { rating: 5, comment: 'Easy', elder: id } })).status, 200);
});

test('activity list records who did what, never the content', async () => {
  await s.call(`/api/elders/${id}/messages`, { pin: fam, method: 'POST', body: { text: 'SECRET-WORDS-123' } });
  await s.call(`/api/elders/${id}/vitals`, { pin: fam, method: 'POST', body: { kind: 'sugar', value: 120, when: 'fasting' } });
  const a = (await s.call(`/api/elders/${id}/activity`, { pin: fam })).body;
  assert.ok(a.activity.length >= 3);
  assert.ok(a.activity.some((x) => x.action === 'added a reading'));
  assert.ok(!JSON.stringify(a).includes('SECRET-WORDS-123'));
  assert.ok(!JSON.stringify(a).includes('127.0.0.1'), 'the address is stored only as a one-way mark');
});

test('download everything, then erase a person completely', async () => {
  const ex = await s.call(`/api/elders/${id}/export`, { pin: fam });
  assert.equal(ex.status, 200);
  assert.equal(ex.body.person.name, 'Test Amma');
  assert.ok(!('token' in ex.body.person) && !('code' in ex.body.person), 'links and codes are never exported');
  assert.equal((await s.call(`/api/elders/${id}/purge-transcripts`, { pin: fam, method: 'POST', body: {} })).status, 200);
  assert.equal((await s.call(`/api/elders/${id}`, { pin: fam, method: 'DELETE' })).status, 200);
  assert.equal((await s.call(`/api/state?elder=${id}`, { pin: fam })).body.elder?.id === id, false);
});

test('the sign-in page script is a file, not inline', async () => {
  const html = (await s.call('/')).body;
  assert.doesNotMatch(html, /<script(?![^>]*src)[^>]*>\s*\S/);
});

test('two different moods in one day never give a half-step mood that breaks the dashboards', async () => {
  const id = (await s.call('/api/elders', { pin: fam, method: 'POST', body: { name: 'Mood Amma' } })).body.id;
  const st = (await s.call(`/api/state?elder=${id}`, { pin: fam })).body;
  const t = new URL(st.elder.links.elder, 'http://x').searchParams.get('t');
  for (const mood of [3, 4]) await s.call(`/api/elder/${id}/mood?t=${t}`, { method: 'POST', body: { mood, sleep: 'good' } });
  const after = (await s.call(`/api/state?elder=${id}`, { pin: fam })).body;
  const moods = after.stats.mood.week.map((d) => d.mood).filter((m) => m !== null);
  assert.ok(moods.length, 'a mood for today should be present');
  for (const m of moods) assert.ok(Number.isInteger(m) && m >= 1 && m <= 5, `day mood ${m} must be a whole number from 1 to 5`);
});
