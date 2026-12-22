import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routine } from '../lib/exercises.js';

// The page script is a plain browser script; run it with a fake `module` to reach its pure maths.
const mod = { exports: {} };
new Function('module', fs.readFileSync(new URL('../public/poseCoach.js', import.meta.url), 'utf8'))(mod);
const { PoseCoach, COACH_TEXT, COACH_UI } = mod.exports;
const { metrics, evaluate } = PoseCoach;

// A person sitting upright, facing the camera. Coordinates are 0..1 like the real model gives.
function body(o = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const set = (i, x, y, v = 0.99) => { lm[i] = { x, y, visibility: v }; };
  const lean = o.lean || 0; // degrees to the picture's right
  const dx = Math.tan((lean * Math.PI) / 180) * 0.3;
  const sw = o.shoulderW ?? 0.3; const tilt = o.tilt || 0;
  set(0, 0.5 + dx + (o.noseOff || 0) * sw, 0.25);
  set(11, 0.5 + dx + sw / 2, 0.4 + tilt); set(12, 0.5 + dx - sw / 2, 0.4 - tilt);
  set(23, 0.5 + 0.08, 0.7); set(24, 0.5 - 0.08, 0.7, o.noHips ? 0.1 : 0.99);
  if (o.noHips) lm[23].visibility = 0.1;
  const w = o.wrist ?? -0.2; // wrist height above the shoulder, in torso lengths
  set(15, 0.5 + dx + sw / 2, 0.4 - w * 0.3); set(16, 0.5 + dx - sw / 2, 0.4 - (o.wristR ?? w) * 0.3);
  set(13, 0.5 + dx + sw / 2, 0.4 - Math.max(w, -0.4) * 0.15); set(14, 0.5 + dx - sw / 2, 0.4 - Math.max(o.wristR ?? w, -0.4) * 0.15); // elbow halfway to the wrist
  if (o.elbowBent) { set(13, 0.5 + dx + sw, 0.3); set(14, 0.5 + dx - sw, 0.3); }
  set(25, 0.58, 0.82 + (o.kneeL || 0)); set(26, 0.42, 0.82 + (o.kneeR || 0));
  set(27, 0.58, 0.95); set(28, 0.42, 0.95);
  return lm;
}
// Ten seconds of frames at 8 per second, each made by fn(time).
const clip = (fn, secs = 8) => Array.from({ length: secs * 8 }, (_, i) => ({ t: i / 8, m: metrics(fn(i / 8)) }));
const run = (id, fn, secs = 8, elapsed = 20) => evaluate(id, clip(fn, secs), secs, elapsed);

test('a good seated posture gets no correction', () => {
  assert.deepEqual(run('breathe-in', () => body()), []);
});

test('leaning, uneven shoulders and a missing person are noticed', () => {
  assert.ok(run('breathe-in', () => body({ lean: 30 })).includes('slouch'));
  assert.ok(run('breathe-in', () => body({ tilt: 0.06 })).includes('uneven'));
  assert.deepEqual(run('breathe-in', () => null), ['frame']);
});

test('a short wobble is not enough to speak up', () => {
  const f = (t) => body({ lean: t > 7 ? 30 : 0 });
  assert.deepEqual(run('breathe-in', f), []);
});

test('arms up: uneven or bent arms and arms that never rise are named', () => {
  assert.ok(run('arms-up', () => body({ wrist: 0.9, wristR: 0.1 })).includes('armsUneven'));
  assert.ok(run('arms-up', () => body({ wrist: 0.9, elbowBent: true })).includes('armsBent'));
  assert.ok(run('arms-up', () => body({ wrist: -0.3 }), 8, 20).includes('armsHigher'));
  assert.deepEqual(run('arms-up', () => body({ wrist: 1 })), []);
});

test('side bend, twist and neck turns need a real movement', () => {
  const swing = (k) => (t) => Math.sin(t * 2) * k;
  assert.ok(run('side-bend', () => body({ lean: 1 })).includes('bendMore'));
  assert.ok(run('side-bend', (t) => body({ lean: swing(50)(t) })).includes('bendLess'));
  assert.deepEqual(run('side-bend', (t) => body({ lean: swing(20)(t) })), []);
  assert.ok(run('twist', () => body()).includes('twistMore'));
  assert.deepEqual(run('twist', (t) => body({ shoulderW: 0.3 - 0.1 * Math.abs(Math.sin(t * 1.5)) })), []);
  assert.ok(run('neck', () => body()).includes('turnHead'));
  assert.deepEqual(run('neck', (t) => body({ noseOff: Math.sin(t * 1.5) * 0.4 })), []);
});

test('marching: both knees staying level is called out, alternating is fine', () => {
  assert.ok(run('march-seated', () => body()).includes('liftKnee'));
  assert.deepEqual(run('march-seated', (t) => body({ kneeL: Math.max(0, Math.sin(t * 2)) * -0.12, kneeR: Math.max(0, -Math.sin(t * 2)) * -0.12 })), []);
});

test('advice waits until the exercise is under way', () => {
  assert.deepEqual(run('twist', () => body(), 8, 5), []);
});

test('every exercise in the routine can be coached, and every message exists in both languages', () => {
  const ids = new Set(['weekday', ...[0, 1, 2, 3, 4, 5, 6].flatMap((d) => ['seated', 'standing'].flatMap((l) => routine(l, d).map((e) => e.id)))]);
  for (const id of ids) assert.doesNotThrow(() => evaluate(id, clip(() => body()), 8, 20));
  assert.deepEqual(Object.keys(COACH_TEXT.hi).sort(), Object.keys(COACH_TEXT.en).sort());
  assert.deepEqual(Object.keys(COACH_UI.hi).sort(), Object.keys(COACH_UI.en).sort());
  for (const lang of ['hi', 'en']) for (const t of Object.values(COACH_TEXT[lang])) assert.ok(t.length > 10 && !/undefined|null/.test(t));
});
