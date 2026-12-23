// The family and doctor screens speak seven languages through numbered sentence tables (public/i18n/portal-*.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const load = () => {
  const ctx = { I18N: {} };
  vm.createContext(ctx);
  for (const f of ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu']) vm.runInContext(fs.readFileSync(`public/i18n/portal-${f}.js`, 'utf8'), ctx, { filename: `portal-${f}.js` });
  return ctx.I18N;
};
// {0} {1} ...: the names and numbers put into a sentence. A {1} right after a letter is a plural ending and may be dropped.
const slots = (s, en) => {
  const all = [...String(s).matchAll(/\{(\d)\}/g)].map((m) => m[1]);
  return en ? all.filter((n) => !new RegExp(`[A-Za-z]\\{${n}\\}`).test(en)) : all;
};

test('every language file loads and only uses numbers that exist in the English list', () => {
  const I = load();
  assert.ok(Object.keys(I.pe).length > 800);
  for (const code of ['hi', 'bn', 'mr', 'te', 'ta', 'gu']) {
    const table = I.pl[code];
    assert.ok(table, `${code} missing`);
    for (const id of Object.keys(table)) assert.ok(I.pe[id], `${code}: sentence ${id} is not in portal-en.js`);
    assert.ok(Object.keys(table).length > 780, `${code} translates too little (${Object.keys(table).length})`);
  }
});

test('translations keep the same names and numbers as the English sentence', () => {
  const I = load();
  const bad = [];
  for (const code of ['hi', 'bn', 'mr', 'te', 'ta', 'gu']) {
    for (const [id, to] of Object.entries(I.pl[code])) {
      const en = I.pe[id];
      const need = [...new Set(slots(en, en))].sort().join();
      const have = [...new Set(slots(to))].sort().join();
      // a translation may leave out a slot only when the English one is a plural ending
      const missing = need.split(',').filter((n) => n && !have.split(',').includes(n));
      if (missing.length) bad.push(`${code} ${id}: needs {${missing}}`);
      const extra = have.split(',').filter((n) => n && !new RegExp(`\\{#?${n}\\}`).test(en));
      if (extra.length) bad.push(`${code} ${id}: has stray {${extra}}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('both screens load the language list and the picker script before their own code', async () => {
  for (const page of ['family', 'doctor']) {
    const html = fs.readFileSync(`public/${page}.html`, 'utf8');
    const at = (s) => html.indexOf(s);
    assert.ok(at('i18n/portal-en.js') > at('i18n.js'), `${page}: portal-en.js after i18n.js`);
    assert.ok(at('portalLang.js') > at('portal-en.js') && at('portalLang.js') < at('common.js'), `${page}: portalLang.js order`);
  }
});
