const id = new URLSearchParams(location.search).get('e') || sessionStorage.getItem('elder') || '';
if (!guard('family', 'doctor')) throw new Error('not signed in');
$('back').href = (getRole() === 'doctor' ? '/doctor.html' : '/family.html') + (getRole() === 'doctor' ? '' : '#memories');
$('print').onclick = () => window.print();
async function load() {
  let s;
  try { s = await get(`/api/state?elder=${id}`); } catch (e) { $('out').replaceChildren(el('p', { textContent: e.message })); return; }
  const e = s.elder;
  const can = Boolean(s.role);
  const list = e.memories.slice().sort((a, b) => a.at.localeCompare(b.at));
  $('out').replaceChildren(
    el('h1', { textContent: `${e.name}: यादें` }),
    el('p', { className: 'muted', textContent: 'In their own words, collected by Hello Health one gentle question at a time.' }),
    ...(list.length ? list.map((m, i) => {
      const q = m.question[m.lang === 'hi' ? 'hi' : 'en'];
      const title = el('input', { value: m.title || '', placeholder: 'Chapter title', style: 'width:100%;font:inherit;font-weight:700;border:1px solid #cbd5e1;border-radius:8px;padding:6px' });
      const body = el('textarea', { rows: 4, value: m.chapter || m.answer });
      return el('div', { className: 'chap' },
        el('h2', { textContent: `${i + 1}. ${m.title || q}` }),
        el('div', { className: 'q', textContent: q }),
        el('p', { textContent: m.chapter || m.answer }),
        can && el('details', { className: 'tools', style: 'display:block;margin:4px 0' }, el('summary', { textContent: 'Tidy this chapter' }), el('div', { className: 'edit' }, title, body,
          el('button', { type: 'button', textContent: 'Save', onclick: async () => { await post(`/api/elders/${e.id}/memories/${m.id}`, { title: title.value, chapter: body.value }, 'PUT').catch((x) => alert(x.message)); load(); } }))));
    }) : [el('p', { textContent: 'No memories yet. Every other day the call asks one question about their life.' })]));
}
load();
