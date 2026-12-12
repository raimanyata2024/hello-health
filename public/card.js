const t = new URLSearchParams(location.search).get('t') || '';
$('print').onclick = () => window.print();
(async () => {
  try {
    const d = await api(`/api/card/${encodeURIComponent(t)}`);
    const k = (label, value) => value ? [el('div', { className: 'k', textContent: label }), el('div', { className: 'v', textContent: value })] : [];
    $('out').replaceChildren(el('div', { className: 'ecard' },
      el('h1', { textContent: 'EMERGENCY HEALTH CARD · आपातकालीन कार्ड' }),
      el('div', { className: 'grid2' },
        el('div', {}, el('div', { className: 'name', textContent: `${d.name}${d.age ? `, ${d.age}` : ''}` }),
          d.profile.bloodGroup ? el('div', { style: 'margin-top:8px' }, el('span', { className: 'blood', textContent: d.profile.bloodGroup })) : null,
          ...k('Allergies · एलर्जी', d.profile.allergies), ...k('Conditions · बीमारियाँ', d.profile.conditions)),
        el('img', { src: `/api/card/${encodeURIComponent(t)}/qr.svg`, alt: 'QR code to this card' })),
      el('div', { className: 'k', textContent: 'Medicines · दवाइयाँ' }),
      ...(d.meds.length ? d.meds.map((m) => el('div', { className: 'v', textContent: `${m.name} · ${m.dose}${m.times.length ? ` · ${m.times.join(', ')}` : ''}` })) : [el('div', { className: 'v', textContent: 'None listed' })]),
      el('div', { className: 'k', textContent: 'Call · संपर्क करें' }),
      ...(d.contacts.length ? d.contacts.map((c) => el('div', { className: 'call' }, el('span', { textContent: c.name }), el('span', { textContent: c.phone }))) : [el('div', { className: 'v', textContent: 'No contacts marked for the card' })]),
      el('div', { className: 'call' }, el('span', { textContent: 'Ambulance · एम्बुलेंस' }), el('span', { textContent: '108' })),
      el('p', { className: 'muted', style: 'font-size:11px;margin:8px 0 0', textContent: 'Made by Hello Health. Medicines are as entered by the family and may be out of date.' })));
  } catch (e) { $('out').replaceChildren(el('div', { className: 'err', textContent: 'This card was not found. Ask the family for a new link.' })); }
})();
