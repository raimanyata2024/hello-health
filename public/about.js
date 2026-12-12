// Live server status and the cost calculator. Nothing here reads a person's data.
const $ = (id) => document.getElementById(id);

fetch('/api/status').then((r) => r.json()).then((s) => {
  const pill = (on, yes, no) => { const e = document.createElement('span'); e.className = `pill ${on ? 'on' : 'off'}`; e.textContent = on ? yes : no; return e; };
  $('liveStatus').replaceChildren(
    pill(s.encryptedAtRest, 'Data encrypted at rest', 'Encryption off on this server'),
    pill(s.phoneReady, 'Phone calls ready', 'Phone calls not set up here'),
    pill(s.aiReady, 'AI reading ready', 'AI reading not set up here'),
    pill(s.voiceReady, 'Natural voice ready', 'Using the built-in voice'),
    pill(true, `${s.people.sample} sample people`, ''),
  );
  $('encNote').textContent = s.encryptedAtRest ? 'It is switched on for this server.' : 'It is off on this server until a key is set.';
  $('retNote').textContent = s.transcriptRetentionDays;
}).catch(() => { $('liveStatus').replaceChildren(); });

const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
function calc() {
  const calls = Number($('iCalls').value);
  const min = Number($('iMin').value);
  const fx = Number($('iFx').value) || 85;
  const bulk = $('iBulk').checked;
  const rate = bulk ? 0.5 / fx : Number($('iRate').value) || 0; // the Indian rate is entered in rupees
  const asr = $('iKeys').checked ? 0 : Number($('iAsr').value) || 0;
  const voice = (900 / 100) * 0.0032; // about 900 characters spoken per call
  const ai = 0.004; // reading a few short answers, per call (assumption)
  const perCall = min * (rate + asr * 0.5) + voice + ai; // speech is only recognised while the person is answering, about half the call
  const month = perCall * calls * 30;
  $('oCalls').textContent = calls; $('oMin').textContent = `${min}`;
  $('rInr').textContent = `₹${INR.format(month * fx)}`;
  $('rUsd').textContent = `About US$${month.toFixed(2)} a month, ${(perCall * fx).toFixed(1)} rupees a call.`;
  $('rFam').textContent = `100 families: about ₹${INR.format(month * fx * 100)} a month.`;
}
for (const id of ['iCalls', 'iMin', 'iRate', 'iAsr', 'iFx', 'iKeys', 'iBulk']) $(id).addEventListener('input', calc);
calc();
