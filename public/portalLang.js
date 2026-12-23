// Language for the family and doctor screens. The pages are written in English; this file swaps each English sentence for the same
// sentence in the chosen language, as the page draws it. The sentences live in public/i18n/portal-en.js (numbered), and each language
// in public/i18n/portal-<code>.js (the same numbers). A sentence with no translation stays in English, never blank.
// Choosing a language reloads the page, so dates, charts and everything the page builds come out in it too.
const PL = (() => {
  const KEY = 'portalLang';
  const saved = localStorage.getItem(KEY);
  const lang = I18N.isLang(saved) ? saved : 'en';
  document.documentElement.lang = lang;
  // The chosen language's sentences, loaded before the page's own scripts run.
  if (lang !== 'en') document.write(`<script src="i18n/portal-${lang}.js"><\/script>`);

  let exact = null; // English sentence -> sentence in the language
  let pats = []; // sentences with {0} {1} in them
  const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  function build() {
    exact = new Map();
    pats = [];
    const table = (I18N.pl && I18N.pl[lang]) || {};
    for (const [id, en0] of Object.entries(I18N.pe || {})) {
      const to = table[id];
      if (to == null || to === '') continue;
      if (!/\{#?\d\}/.test(en0)) { exact.set(en0, to); continue; }
      // {0}: any text. {#0}: digits only. A {1} right after a letter ("medicine{1}") is a plural ending: "", "s" or "es".
      const en = en0.replace(/([A-Za-z])\{(\d)\}/g, '$1{s$2}');
      const order = [];
      const src = esc(en).replace(/\{(s|#)?(\d)\}/g, (_, k, n) => {
        if (k === 's') return '(?:s|es)?';
        order.push(Number(n));
        return k === '#' ? '(\\d+)' : '(.*?)';
      });
      const literal = en.replace(/\{[s#]?\d\}/g, '').trim();
      if (literal.length < 3) continue;
      pats.push({ re: new RegExp(`^${src}$`, 's'), order, to, size: literal.length });
    }
    pats.sort((a, b) => b.size - a.size);
  }
  function tr(raw, depth = 0) {
    if (lang === 'en') return raw;
    if (!exact) build();
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const core = m[2];
    if (!core) return raw;
    let out = exact.get(core);
    if (out == null && depth < 2) {
      for (const p of pats) {
        const g = p.re.exec(core);
        if (!g) continue;
        const vals = {};
        p.order.forEach((n, i) => { vals[n] = tr(g[i + 1], depth + 1); });
        out = p.to.replace(/\{(\d)\}/g, (_, n) => vals[n] ?? '');
        break;
      }
    }
    if (out == null && depth < 2 && core.includes(' · ')) {
      const parts = core.split(' · ');
      const done = parts.map((x) => tr(x, depth + 1));
      if (done.some((x, i) => x !== parts[i])) out = done.join(' · ');
    }
    return out == null ? raw : m[1] + out + m[3];
  }

  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const orig = new WeakMap(); // text node -> the English it was given
  const mine = new WeakMap(); // text node -> the translated text we put in it
  const origAttr = new WeakMap(); // element -> { attr: [english, translated] }
  const skip = (n) => { const p = n.parentElement; return !p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.tagName) || p.closest('[data-notr]'); };

  function text(n) {
    if (skip(n)) return;
    const cur = n.nodeValue;
    if (mine.get(n) === cur) return; // our own change coming back round
    orig.set(n, cur);
    const to = tr(cur);
    if (to !== cur) { mine.set(n, to); n.nodeValue = to; }
  }
  function attrs(e) {
    if (e.closest('[data-notr]')) return;
    let rec = origAttr.get(e);
    for (const a of ATTRS) {
      if (!e.hasAttribute(a)) continue;
      const cur = e.getAttribute(a);
      if (rec?.[a] && rec[a][1] === cur) continue;
      const to = tr(cur);
      rec = rec || {};
      rec[a] = [cur, to];
      origAttr.set(e, rec);
      if (to !== cur) e.setAttribute(a, to);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) (n.nodeType === 3 ? text(n) : attrs(n));
  }

  function picker() {
    const bar = document.querySelector('.topbar .grow');
    if (!bar || document.getElementById('portalLang')) return;
    const sel = document.createElement('select');
    sel.id = 'portalLang';
    sel.className = 'langsel';
    sel.setAttribute('data-notr', '');
    sel.setAttribute('aria-label', 'Language');
    sel.title = 'Language';
    for (const l of I18N.langs) sel.append(Object.assign(document.createElement('option'), { value: l.code, textContent: l.native, selected: l.code === lang }));
    sel.onchange = () => { localStorage.setItem(KEY, sel.value); location.reload(); };
    bar.after(sel);
  }

  document.addEventListener('DOMContentLoaded', () => {
    picker();
    if (lang === 'en') return;
    walk(document.documentElement);
    new MutationObserver((list) => {
      for (const r of list) {
        if (r.type === 'characterData') text(r.target);
        else if (r.type === 'attributes') attrs(r.target);
        else r.addedNodes.forEach(walk);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });

  return { lang, tr, bcp: () => I18N.bcp(lang) };
})();
