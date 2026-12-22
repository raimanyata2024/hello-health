// Offline mode: the app is installable, the shell is kept for no-internet use, and answers given offline arrive with their real time.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startServer } from './helpers.mjs';

const pub = (p) => new URL(`../public/${p}`, import.meta.url);
let s; let fam; let id; let t;
before(async () => {
  s = await startServer();
  fam = '555555';
  id = (await s.call('/api/elders', { pin: fam, method: 'POST', body: { name: 'Offline Amma' } })).body.id;
  const st = (await s.call(`/api/state?elder=${id}`, { pin: fam })).body;
  t = new URL(st.elder.links.elder, 'http://x').searchParams.get('t');
});
after(async () => { await s.stop(); s.cleanup(); });

test('manifest is valid and its icons exist', () => {
  const m = JSON.parse(fs.readFileSync(pub('manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/elder.html');
  assert.ok(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.sizes === '512x512'));
  for (const i of m.icons) assert.ok(fs.existsSync(pub(i.src.slice(1))), i.src);
});

test('every file the service worker keeps really exists, and the elder page wires it up', () => {
  const sw = fs.readFileSync(pub('sw.js'), 'utf8');
  const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const f of shell) assert.ok(fs.existsSync(pub(f.slice(1))), f);
  const html = fs.readFileSync(pub('elder.html'), 'utf8');
  assert.match(html, /rel="manifest"/);
  assert.match(html, /src="offline.js"/);
  // every script the page loads must be kept, or the page opens half-built offline
  for (const src of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(shell.includes(`/${src[1]}`), `${src[1]} is loaded but not kept offline`);
  // and nothing personal is stored by the worker
  assert.doesNotMatch(sw, /\/api\/elder/);
});

test('service worker and manifest are served, and the worker is never cached by the browser', async () => {
  const w = await s.call('/sw.js');
  assert.equal(w.status, 200);
  assert.match(w.headers.get('content-type'), /javascript/);
  assert.equal(w.headers.get('cache-control'), 'no-cache');
  const m = await s.call('/manifest.webmanifest');
  assert.equal(m.status, 200);
  assert.match(m.headers.get('content-type'), /json/);
});

test('an answer saved offline keeps the time it was given', async () => {
  const at = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  assert.equal((await s.call(`/api/elder/${id}/mood?t=${t}`, { method: 'POST', body: { mood: 4, sleep: 'good', at } })).status, 200);
  assert.equal((await s.call(`/api/elder/${id}/exercise?t=${t}`, { method: 'POST', body: { minutes: 10, at } })).status, 200);
  const db = JSON.parse(fs.readFileSync(s.file, 'utf8'));
  const e = (Array.isArray(db.elders) ? db.elders : Object.values(db.elders || {})).find((x) => x.id === id);
  assert.ok(e, 'the saved record should be readable in the test setup');
  assert.equal(e.moods.at(-1).at, at);
  assert.equal(e.exercise.at(-1).at, at);
});

test('a made-up or old time is ignored', async () => {
  const before = Date.now();
  const bad = ['2001-01-01T00:00:00Z', 'yesterday', new Date(Date.now() + 86400000).toISOString()];
  for (const at of bad) await s.call(`/api/elder/${id}/pain?t=${t}`, { method: 'POST', body: { region: 'head', level: 2, at } });
  const db = JSON.parse(fs.readFileSync(s.file, 'utf8'));
  const e = (Array.isArray(db.elders) ? db.elders : Object.values(db.elders || {})).find((x) => x.id === id);
  assert.ok(e);
  for (const p of e.pains.slice(-3)) assert.ok(Date.parse(p.at) >= before - 1000, `ignored ${p.at}`);
});

test('the home answer carries family numbers for the help screen', async () => {
  await s.call(`/api/elders/${id}/profile`, { pin: fam, method: 'PUT', body: { contacts: [{ name: 'Son', role: 'family', phone: '+919800000001' }] } });
  const home = (await s.call(`/api/elder/${id}/home?t=${t}`)).body;
  assert.ok(Array.isArray(home.family));
});
