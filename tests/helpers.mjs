// Starts a real copy of the server on a spare port with its own empty data file, and gives tests small helpers.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';

const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

export async function startServer(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-test-'));
  const port = await freePort();
  const env = {
    ...process.env,
    PORT: String(port), DB_FILE: path.join(dir, 'db.json'), DOCTOR_PIN: '777777', APP_PIN: '555555',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', TWILIO_ACCOUNT_SID: '', TWILIO_AUTH_TOKEN: '', GEMINI_API_KEY: '', ANTHROPIC_API_KEY: '', DATA_KEY: '', BASE_URL: '',
    ...extra,
  };
  // serverless: load the app the way Vercel does (an exported app, no listening, no clock) and serve it from a tiny wrapper.
  const args = extra.SERVERLESS ? ['-e', `import('./server.js').then(async (m) => { const http = await import('node:http'); http.createServer(m.default).listen(${port}); })`] : ['server.js'];
  if (extra.SERVERLESS) env.VERCEL = '1';
  const child = spawn('node', args, { env, cwd: new URL('..', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => (log += d)); child.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const base = `http://127.0.0.1:${port}`;
  const call = async (p, { pin, method = 'GET', body, headers = {} } = {}) => {
    const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(pin ? { 'x-app-pin': pin } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, headers: r.headers, body: ct.includes('json') ? await r.json() : await r.text() };
  };
  return {
    base, dir, call, log: () => log, file: path.join(dir, 'db.json'),
    stop: () => new Promise((res) => { child.once('exit', res); child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 4000).unref(); }),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}
export const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
