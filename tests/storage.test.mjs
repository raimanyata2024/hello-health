// Data survives a restart, is encrypted when a key is set, is never overwritten when unreadable, and guessing PINs is slowed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { startServer } from './helpers.mjs';

test('what you save is still there after a restart', async () => {
  const a = await startServer();
  const id = (await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Persisting Amma' } })).body.id;
  await a.call(`/api/elders/${id}/vitals`, { pin: '555555', method: 'POST', body: { kind: 'bp', sys: 128, dia: 82 } });
  await a.stop(); // a stop request writes everything first
  const again = await startServer({ DB_FILE: a.file });
  const st = (await again.call(`/api/state?elder=${id}`, { pin: '555555' })).body;
  assert.equal(st.elder.name, 'Persisting Amma');
  assert.equal(st.stats.vitals.bp.at(-1).sys, 128);
  await again.stop(); a.cleanup();
});

test('with a key, the data file and scans are encrypted, and the app still works', async () => {
  const key = crypto.randomBytes(32).toString('hex');
  const a = await startServer({ DATA_KEY: key });
  const id = (await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Zebra Quokka' } })).body.id;
  assert.equal((await a.call('/api/status')).body.encryptedAtRest, true);
  await a.stop();
  const raw = fs.readFileSync(a.file);
  assert.equal(raw.subarray(0, 4).toString(), 'HHE1');
  assert.ok(!raw.toString('latin1').includes('Zebra Quokka'), 'the name must not appear in the file');
  const again = await startServer({ DB_FILE: a.file, DATA_KEY: key });
  assert.equal((await again.call(`/api/state?elder=${id}`, { pin: '555555' })).body.elder.name, 'Zebra Quokka');
  await again.stop(); a.cleanup();
});

test('turning encryption on later encrypts the existing file', async () => {
  const a = await startServer();
  await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Plain Now' } });
  await a.stop();
  assert.ok(fs.readFileSync(a.file, 'utf8').includes('Plain Now'));
  const b = await startServer({ DB_FILE: a.file, DATA_KEY: crypto.randomBytes(32).toString('hex') });
  await b.stop();
  assert.equal(fs.readFileSync(a.file).subarray(0, 4).toString(), 'HHE1');
  a.cleanup();
});

test('a wrong key never overwrites the encrypted file', async () => {
  const a = await startServer({ DATA_KEY: crypto.randomBytes(32).toString('hex') });
  await a.stop();
  const before = fs.readFileSync(a.file);
  const code = await new Promise((res) => {
    const p = spawn('node', ['server.js'], { env: { ...process.env, PORT: '0', DB_FILE: a.file, DATA_KEY: crypto.randomBytes(32).toString('hex') }, cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' });
    p.on('exit', res);
    setTimeout(() => p.kill('SIGKILL'), 8000).unref();
  });
  assert.equal(code, 1, 'the server must stop instead of starting empty');
  assert.ok(fs.readFileSync(a.file).equals(before), 'the file is untouched');
  assert.ok(fs.readdirSync(a.dir).some((f) => f.includes('unreadable')), 'a copy was kept');
  a.cleanup();
});

test('a daily backup is kept next to the data file', async () => {
  const a = await startServer();
  await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Backed Up' } }); // first save
  await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Second' } }); // second save: the file now exists to copy
  await a.stop();
  const dir = path.join(a.dir, 'backups');
  assert.ok(fs.existsSync(dir) && fs.readdirSync(dir).length >= 1);
  a.cleanup();
});

test('too many wrong PINs lock that address out, even for the right PIN', async () => {
  const a = await startServer();
  for (let i = 0; i < 8; i++) assert.equal((await a.call('/api/login', { method: 'POST', body: { role: 'family', pin: '000000' } })).status, 401);
  const locked = await a.call('/api/login', { method: 'POST', body: { role: 'family', pin: '555555' } });
  assert.equal(locked.status, 429);
  assert.equal((await a.call('/api/state', { pin: '555555' })).status, 429, 'a locked address stays locked, so a lucky guess cannot get through');
  await a.stop(); a.cleanup();
});

test('wrong PINs sent with requests are counted too, and wrong elder codes lock', async () => {
  const a = await startServer();
  for (let i = 0; i < 8; i++) await a.call('/api/state', { pin: 'guess' + i });
  assert.equal((await a.call('/api/state', { pin: '555555' })).status, 429);
  await a.stop();
  const b = await startServer();
  for (let i = 0; i < 8; i++) await b.call('/api/elder-login', { method: 'POST', body: { code: '0000' } });
  assert.equal((await b.call('/api/elder-login', { method: 'POST', body: { code: '0000' } })).status, 429);
  await b.stop();
  const c = await startServer({ ELDER_CODE_LOGIN: '0' });
  assert.equal((await c.call('/api/elder-login', { method: 'POST', body: { code: '1234' } })).status, 403);
  await c.stop(); a.cleanup(); b.cleanup(); c.cleanup();
});

test('backups are encrypted too when a key is set', async () => {
  const a = await startServer();
  await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Plain Backup' } });
  await a.call('/api/elders', { pin: '555555', method: 'POST', body: { name: 'Two' } });
  await a.stop();
  const dir = path.join(a.dir, 'backups');
  assert.ok(fs.readdirSync(dir).some((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('Plain Backup')));
  const b = await startServer({ DB_FILE: a.file, DATA_KEY: crypto.randomBytes(32).toString('hex') });
  await b.stop();
  for (const f of fs.readdirSync(dir)) assert.equal(fs.readFileSync(path.join(dir, f)).subarray(0, 4).toString(), 'HHE1', `${f} is still readable`);
  a.cleanup();
});
