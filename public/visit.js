const id = new URLSearchParams(location.search).get('e') || sessionStorage.getItem('elder') || '';
if (!guard('family', 'doctor')) throw new Error('not signed in');
$('back').href = getRole() === 'doctor' ? '/doctor.html' : '/family.html';
$('print').onclick = () => window.print();
const row = (a, b) => el('div', { className: 'rowline' }, el('span', { textContent: a }), el('span', { textContent: b }));
const sec = (t, ...kids) => [el('h2', { textContent: t }), ...kids];
async function load() {
  let d;
  try { d = await get(`/api/elders/${id}/visit`); } catch (e) { $('out').replaceChildren(el('div', { className: 'err', textContent: e.message })); return; }
  const s = d.stats;
  const labs = d.labs.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-2).reverse();
  const flagged = (l) => l.tests.filter((t) => t.flag === 'low' || t.flag === 'high');
  const sheet = el('div', { className: 'sheet' },
    el('h1', { textContent: `${d.elder.name}: summary for the doctor` }),
    el('p', { className: 'muted', textContent: `${d.elder.age ? `${d.elder.age} years · ` : ''}${d.elder.profile.bloodGroup ? `Blood group ${d.elder.profile.bloodGroup} · ` : ''}Prepared ${new Date().toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}. Last 7 days unless stated.` }),
    d.elder.profile.conditions && el('p', { textContent: `Conditions: ${d.elder.profile.conditions}` }),
    d.elder.profile.allergies && el('p', { textContent: `Allergies: ${d.elder.profile.allergies}` }),
    ...sec('Medicines',
      ...d.meds.map((m) => row(`${m.name} · ${m.dose}${m.purpose ? ` · ${forPurpose(m.purpose)}` : ''}`, m.times.join(', ') || 'as needed')),
      el('p', { textContent: s.adherence === null ? 'No reminder calls yet.' : `Taken ${s.taken} of ${s.total} doses (${s.adherence}%).` }),
      ...s.duplicates.map((x) => el('p', { textContent: `⚠️ ${x.note}` }))),
    ...sec('Blood pressure, sugar and weight',
      el('p', { textContent: [s.vitals.bp.length && `BP: last ${s.vitals.bp.slice(-5).map((v) => `${v.sys}/${v.dia}`).join(', ')}`, s.vitals.sugar.length && `Sugar: last ${s.vitals.sugar.slice(-5).map((v) => v.value).join(', ')}`, s.vitals.weight.length && `Weight: ${s.vitals.weight.slice(-1)[0].value} kg`].filter(Boolean).join(' · ') || 'No readings entered.' }),
      el('p', { className: 'muted', textContent: s.vitals.weekOut ? `${s.vitals.weekOut} reading(s) outside the set limits this week.` : '' })),
    ...sec('Latest lab reports', ...(labs.length ? labs.map((l) => el('div', {},
      el('p', {}, el('b', { textContent: `${l.title} (${shortDate(l.date)})` })),
      ...(flagged(l).length ? flagged(l).map((t) => row(t.label.en, `${t.value} ${t.unit} · ${t.flag === 'high' ? 'above' : 'below'} the usual ${t.low ?? ''}–${t.high ?? ''}`)) : [el('p', { className: 'muted', textContent: 'All values in the usual range.' })]))) : [el('p', { className: 'muted', textContent: 'No confirmed reports.' })])),
    ...sec('Symptoms, side effects and pain',
      el('p', { textContent: s.symptoms.length ? `Symptoms mentioned: ${s.symptoms.map((x) => `${x.name} ×${x.count}`).join(', ')}.` : 'No symptoms mentioned this week.' }),
      ...d.effects.filter((x) => x.answer === 'yes').map((x) => el('p', { textContent: `Possible side effect of ${x.medicine}: ${x.question}` })),
      ...(d.pains.length ? [el('p', { textContent: `Pain reported: ${d.pains.slice(-4).map((p) => `${p.region} ${p.level}/5 (${shortDate(p.at)})`).join(', ')}.` })] : [])),
    ...sec('Mind and daily life',
      el('p', { textContent: s.mood.avg === null ? 'No mood answers yet.' : `Mood ${s.mood.avg.toFixed(1)} of 5 on average${s.mood.lonelyDays ? `; felt lonely on ${s.mood.lonelyDays} day(s)` : ''}.` }),
      el('p', { textContent: s.voice.drift ? `Conversation has changed from their usual: ${s.voice.reasons.map((r) => r.en).join('; ')}. This is an observation, not a diagnosis.` : s.voice.ready ? 'Conversation steady against their own usual.' : 'Still learning their usual way of talking.' }),
      el('p', { textContent: `Exercise on ${s.exercise.days} of the last 7 days.` })),
    ...sec('Questions from the family', ...(d.questions.length ? [el('ul', {}, ...d.questions.map((q) => el('li', { textContent: q.text })))] : [el('p', { className: 'muted', textContent: 'None written.' })])),
    el('p', { className: 'muted', style: 'margin-top:18px;font-size:12px', textContent: 'Made by Hello Health from calls and entries by family and doctor. It records what was said. It does not diagnose or advise.' }));
  $('out').replaceChildren(sheet);
}
load();
