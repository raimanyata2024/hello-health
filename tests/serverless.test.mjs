// A hosted site (Vercel) may answer one visitor from several copies of the server, each with its own empty memory.
// The sample people and the sample sign-in must behave the same on every copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.mjs';

test('a sample sign-in made on one copy works on another, with the same people and links', async () => {
  const a = await startServer({ SERVERLESS: '1', DB_FILE: '' });
  const b = await startServer({ SERVERLESS: '1', DB_FILE: '' });
  try {
    const login = (await a.call('/api/demo-login', { method: 'POST', body: { role: 'family' } })).body;
    // copy B has never seen this visitor and has not built the sample people
    const onB = await b.call('/api/state', { pin: login.pin });
    assert.equal(onB.status, 200, 'the key must be accepted by the other copy');
    const onA = await a.call('/api/state', { pin: login.pin });
    const idsA = onA.body.elders.map((e) => e.id).sort();
    const idsB = onB.body.elders.map((e) => e.id).sort();
    assert.equal(idsA.length, 6);
    assert.deepEqual(idsA, idsB, 'the same people have the same ids on every copy');
    const st = (await b.call(`/api/state?elder=${login.elder}`, { pin: login.pin })).body;
    const linkA = (await a.call(`/api/state?elder=${login.elder}`, { pin: login.pin })).body.elder.links;
    assert.deepEqual(st.elder.links, linkA, 'elder and card links are identical');
    // the elder's own page and the emergency card open on the other copy too
    const elderUrl = new URL(linkA.elder, 'http://x');
    const elder = await b.call(`/api/elder/${elderUrl.searchParams.get('e')}/home?t=${elderUrl.searchParams.get('t')}`);
    assert.equal(elder.status, 200, 'the elder page opens on a fresh copy');
    const card = await b.call(`/api/card/${new URL(linkA.card, "http://x").searchParams.get("t")}`);
    assert.equal(card.status, 200, 'the emergency card opens on a fresh copy');
  } finally { await a.stop(); await b.stop(); a.cleanup(); b.cleanup(); }
});

test('a made-up or expired sample key is refused', async () => {
  const a = await startServer({ SERVERLESS: '1', DB_FILE: '' });
  try {
    assert.equal((await a.call('/api/state', { pin: 'demo-doctor.zzzzzz.000000000000000000000000' })).status, 401);
    const good = (await a.call('/api/demo-login', { method: 'POST', body: { role: 'doctor' } })).body.pin;
    assert.equal((await a.call('/api/doctor/today', { pin: good })).status, 200);
    assert.equal((await a.call('/api/doctor/today', { pin: good.replace('demo-doctor', 'demo-family') })).status, 401, 'the role cannot be swapped');
  } finally { await a.stop(); a.cleanup(); }
});
