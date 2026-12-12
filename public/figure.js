// The exercise demonstrator: an illustrated person built from joints (shoulders, elbows, hips, knees, neck).
// Every exercise is a small function of time that sets the angles, so each movement matches what the voice says.
// Use:  const fig = createFigure(hostElement);  fig.set('arms-up');  fig.pause(true);  fig.destroy();
const FIGURE = (() => {
  const CX = 130; const GROUND = 274;
  const T = 60; const S = 62; const U = 44; const F = 40; // thigh, shin, upper arm, forearm
  const C = {
    skin: '#e3b087', skinD: '#d29c70', hand: '#dca779', handLine: '#b98457',
    kurta: '#f2e6cc', kurtaD: '#dccba6', kurtaLine: '#cdb98f',
    trouser: '#4b4f5c', trouserD: '#383b46', shoe: '#6b4630', shoeD: '#4a2f20',
    hair: '#ececf1', hairD: '#d6d6de', wood: '#c89a63', woodD: '#a97a47', woodL: '#d3a76f',
  };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
  const ramp = (t, a, b) => ease((t - a) / (b - a));
  const pulse = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d); // 0 up to 1 between a-b, back down between c-d
  const lerp = (a, b, k) => a + (b - a) * k;
  const rad = (d) => (d * Math.PI) / 180;
  const kf = (t, pts) => { // eased keyframes [[time, value], ...]
    for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], ease((t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0] || 1)));
    return pts[pts.length - 1][1];
  };

  const lap = { ik: { x: 27, y: -3 } }; // hands resting on the thighs
  const seatSides = { ik: { x: 40, y: 4 } }; // hands holding the sides of the seat
  const rail = { ik: { x: 54, rail: true } }; // hands on the chair back
  const base = () => ({
    sit: 1, rise: 0, lean: 0, tw: 0, yaw: 0, tilt: 0, breath: 0, eyes: 0, shr: [0, 0], chair: 'seat',
    aR: lap, aL: lap, // R = the person's right = the left of the picture
    lR: { lift: 0, ext: 0, ab: 0, rot: 0, ox: 0, oy: 0 }, lL: { lift: 0, ext: 0, ab: 0, rot: 0, ox: 0, oy: 0 },
  });
  const legs = (r, l) => ({ lR: { lift: 0, ext: 0, ab: 0, rot: 0, ox: 0, oy: 0, ...r }, lL: { lift: 0, ext: 0, ab: 0, rot: 0, ox: 0, oy: 0, ...l } });

  // One function per exercise id (see lib/exercises.js). t = seconds since the step began, P = seconds per spoken line,
  // so what the person on screen does always matches the sentence being spoken at that moment.
  const cyc = (t, period, a, b, c, d) => pulse(t % period, a, b, c, d);
  const EX = {
    'breathe-in': (t) => { const b = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 6); return { breath: b, shr: [0, -3 * b], tilt: -2 * b }; },
    'breathe-out': (t, P) => { const b = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 7); return { breath: b, shr: [0, -3 * b], eyes: t > 4 ? 1 : 0 }; },
    'arms-up': (t, P) => {
      // line 1: raise both arms and hold; line 2: bring them down; line 3: up and down with the breath
      const u = t < P ? ramp(t, 0.5, 5.5) : t < 2 * P ? 1 - ramp(t, P + 0.5, P + 5.5) : cyc(t - 2 * P, 8, 0.3, 2.8, 3.8, 6.2);
      const arm = { a: lerp(8, 172, u), b: lerp(5, 0, u) };
      return { aR: arm, aL: arm, breath: u * 0.6, tilt: -1.5 * u };
    },
    shoulder: (t, P) => {
      // line 1: arms loose; line 2: roll backwards; line 3: roll forwards
      const rolling = t >= P; const dir = t < 2 * P ? 1 : -1;
      const p = (2 * Math.PI * (t - P)) / 3.4; const up = rolling ? 0.5 - 0.5 * Math.cos(p) : 0; const fade = rolling ? ramp(t, P, P + 1.5) : 0;
      return { shr: [dir * Math.sin(p) * 3 * fade, -10 * up * fade], aR: { a: 10, b: -4 }, aL: { a: 10, b: -4 } };
    },
    'march-seated': (t, P) => { const s = t < P * 0.4 ? 0 : Math.sin((2 * Math.PI * (t - P * 0.4)) / 3.2); return { aR: seatSides, aL: seatSides, ...legs({ lift: Math.max(0, s) ** 0.8 }, { lift: Math.max(0, -s) ** 0.8 }) }; },
    ankle: (t, P) => {
      // line 1: lift one foot; line 2: circle it one way; line 3: the other way, then the other foot
      const swap = 2 * P + 11;
      const lift = (a, b, c, d) => pulse(t, a, b, c, d);
      const Rl = lift(0.5, 3, swap - 2.5, swap); const Ll = lift(swap + 2, swap + 4.5, 1e9, 1e9 + 1);
      const spin = (from, dir) => (t > from ? dir * (2 * Math.PI * (t - from)) / 1.8 : 0);
      const pr = t < 2 * P ? spin(4, 1) : spin(2 * P, -1); const pl = spin(swap + 5, 1);
      const foot = (e, p, on) => ({ lift: 0.5 * e, ext: 0.22 * e, rot: 30 * Math.sin(p) * on * e, ox: 5 * Math.cos(p) * on * e, oy: 3 * Math.sin(p) * on * e });
      return { aR: seatSides, aL: seatSides, ...legs(foot(Rl, pr, t > 4 ? 1 : 0), foot(Ll, pl, t > swap + 5 ? 1 : 0)) };
    },
    neck: (t, P) => {
      // line 1: sit tall, shoulders relaxed; line 2: turn to the right and pause; line 3: turn to the left
      const turn = (m) => cyc(m, 8, 0.4, 2.4, 5, 7);
      const y = t < P ? 0 : t < 2 * P ? -turn(t - P) : turn(t - 2 * P);
      return { yaw: y, tilt: y * 4, shr: [0, t < P ? -3 * pulse(t, 0.5, 2, 4, 6) : 0] };
    },
    wrist: (t, P) => {
      // line 1: stretch both hands out in front; line 2: close fists tightly, open fingers wide; line 3: circle the wrists
      const m = t - P;
      const fist = t < P || t >= 2 * P ? 0 : cyc(m, 3.4, 0.5, 1.1, 2.1, 2.8);
      const hr = t >= 2 * P ? 40 * Math.sin((2 * Math.PI * (t - 2 * P)) / 2.2) : 0;
      const arm = { fwd: true, fist: fist > 0.5 ? 1 : 0, hr };
      return { aR: arm, aL: arm };
    },
    'side-bend': (t, P) => {
      // line 1: raise the right arm over the head; line 2: lean to the left and come back; line 3: switch arms, lean the other way
      const sw = 2 * P; const right = t < sw;
      const up = right ? pulse(t, 0.5, 3.5, sw - 3, sw - 0.5) : pulse(t, sw + 1, sw + 4, 1e9, 1e9 + 1);
      const leanT = right ? t - 6 : t - sw - 7;
      const l = leanT > 0 ? pulse(leanT % 8, 0.2, 2.4, 3.6, 5.8) : 0;
      const arm = { a: lerp(8, 172, up), b: lerp(5, 0, up) };
      const rest = { ik: lap.ik };
      return { lean: (right ? 17 : -17) * l, aR: right ? arm : rest, aL: right ? rest : arm };
    },
    'leg-extend': (t, P) => {
      // line 1: sit back; line 2: straighten one leg and hold; line 3: lower it, then the other leg
      const sw = 2 * P + 4;
      const r = t < sw ? cyc(Math.max(0, t - 5), 8, 0, 2.4, 4.6, 6.8) * (t > 5 ? 1 : 0) : 0;
      const l = t < sw ? 0 : cyc(t - sw, 8, 0.5, 2.9, 5.1, 7.3);
      return { aR: seatSides, aL: seatSides, ...legs({ ext: r, lift: 0.3 * r }, { ext: l, lift: 0.3 * l }) };
    },
    twist: (t, P) => {
      // line 1: sit tall, arms crossed; line 2: twist to the right; line 3: back to the middle, then twist to the left
      const sw = 2 * P;
      const turn = (m) => cyc(m, 9, 0.4, 2.6, 5, 7.2);
      const tw = t < 6 ? 0 : t < sw ? -turn(t - 6) : turn(t - sw);
      return { tw, yaw: tw * 0.75, aR: { cross: true }, aL: { cross: true } };
    },
    'sit-stand': (t, P) => {
      // line 1: sit near the front edge; line 2: stand up slowly; line 3: sit back down, keep repeating
      let sit = 1;
      if (t >= P + 0.5 && t < 2 * P) sit = 1 - ramp(t, P + 0.5, P + 5);
      else if (t >= 2 * P) { const m = (t - 2 * P) % 16; sit = m < 4 ? ramp(m, 0, 4) : m < 8 ? 1 : m < 12 ? 1 - ramp(m, 8, 12) : 0; }
      return { sit, aR: { a: 12, b: 0, f: 0.85 }, aL: { a: 12, b: 0, f: 0.85 } };
    },
    heel: (t, P) => ({ sit: 0, chair: 'rail', rise: 13 * (t < P * 0.6 ? 0 : cyc(t - P * 0.6, 5, 0.3, 1.8, 2.8, 4.4)), aR: rail, aL: rail }),
    'march-standing': (t, P) => { const s = t < P * 0.4 ? 0 : Math.sin((2 * Math.PI * (t - P * 0.4)) / 3.2); return { sit: 0, chair: 'rail', aR: rail, aL: rail, ...legs({ lift: Math.max(0, s) ** 0.8 }, { lift: Math.max(0, -s) ** 0.8 }) }; },
    'side-leg': (t, P) => {
      // line 1: stand holding the chair; line 2: lift one leg out to the side; line 3: lower it, then the other leg
      const sw = 2 * P + 2;
      const r = t < sw ? (t < 5 ? 0 : cyc(t - 5, 8, 0, 2.4, 4.6, 6.8)) : 0; const l = t < sw ? 0 : cyc(t - sw, 8, 0.5, 2.9, 5.1, 7.3);
      return { sit: 0, chair: 'rail', aR: rail, aL: rail, lean: (l - r) * 3, ...legs({ ab: 27 * r }, { ab: 27 * l }) };
    },
  };
  const ALIAS = { breathe: 'breathe-in', march: 'march-seated' };

  // ---- drawing ----
  const NS = 'http://www.w3.org/2000/svg';
  const hand = (cls) => `
    <g class="${cls}">
      <g class="open">
        <rect x="-6.5" y="-1" width="13" height="13" rx="4.5" fill="${C.hand}"/>
        <rect x="-6.4" y="8" width="3" height="14" rx="1.5" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
        <rect x="-3.1" y="8" width="3" height="16" rx="1.5" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
        <rect x="0.2" y="8" width="3" height="15" rx="1.5" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
        <rect x="3.4" y="8" width="3" height="12" rx="1.5" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
        <rect class="thumb" x="-1.8" y="0" width="3.6" height="11" rx="1.8" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
      </g>
      <g class="fist" style="display:none">
        <rect x="-7" y="-1" width="14" height="15" rx="5.5" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
        <path d="M-3.4 6.5 V12.5 M0 6.5 V13 M3.4 6.5 V12.5" stroke="${C.handLine}" stroke-width="1" stroke-linecap="round" fill="none"/>
        <rect class="thumbF" x="-4.6" y="9.6" width="9.2" height="4" rx="2" fill="${C.hand}" stroke="${C.handLine}" stroke-width=".6"/>
      </g>
    </g>`;
  const armSvg = (k) => `
    <g class="arm ${k}">
      <path class="uaU" stroke="${C.kurtaD}" stroke-width="18" stroke-linecap="round" fill="none"/>
      <path class="uaS" stroke="${C.kurta}" stroke-width="15" stroke-linecap="round" fill="none"/>
      <path class="faSk" stroke="${C.skinD}" stroke-width="9" stroke-linecap="round" fill="none"/>
      <path class="faU" stroke="${C.kurtaD}" stroke-width="15.5" stroke-linecap="round" fill="none"/>
      <path class="faS" stroke="${C.kurta}" stroke-width="12.5" stroke-linecap="round" fill="none"/>
      <circle class="cap" r="9" fill="${C.kurta}"/>
      ${hand(`hand ${k}`)}
    </g>`;
  const legSvg = (k) => `
    <g class="leg ${k}">
      <path class="thU" stroke="${C.trouserD}" stroke-width="24" stroke-linecap="round" fill="none"/>
      <path class="thS" stroke="${C.trouser}" stroke-width="21" stroke-linecap="round" fill="none"/>
      <path class="shU" stroke="${C.trouserD}" stroke-width="19" stroke-linecap="round" fill="none"/>
      <path class="shS" stroke="${C.trouser}" stroke-width="16" stroke-linecap="round" fill="none"/>
      <g class="foot">
        <ellipse cx="0" cy="3" rx="12.5" ry="7" fill="${C.shoe}"/>
        <path d="M-12 7 Q0 12.5 12 7" stroke="${C.shoeD}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M-5 -1 Q0 -4 5 -1" stroke="#8a6046" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      </g>
    </g>`;
  const SVG = `
<svg class="fig" viewBox="0 0 260 300" role="img" aria-label="A friendly person showing the exercise">
  <ellipse cx="130" cy="276" rx="92" ry="7" fill="#0f172a" opacity=".1"/>
  <g class="chairSeat">
    <rect class="cBack" rx="8" fill="${C.wood}"/>
    <rect class="cRail" rx="4.5" fill="${C.woodD}"/>
    <rect class="cLegL" width="8" rx="2.5" fill="${C.woodD}"/><rect class="cLegR" width="8" rx="2.5" fill="${C.woodD}"/>
    <rect class="cSeat" rx="6" fill="${C.woodL}"/>
  </g>
  <g class="legs">${legSvg('lR')}${legSvg('lL')}</g>
  <g class="chairRail" style="display:none">
    <rect class="rPostL" width="8" rx="2.5" fill="${C.woodD}"/><rect class="rPostR" width="8" rx="2.5" fill="${C.woodD}"/>
    <rect class="rTop" height="9" rx="4.5" fill="${C.wood}"/>
  </g>
  <g class="upper">
    <rect class="neck" width="13" height="22" rx="5.5" fill="${C.skinD}"/>
    <g class="torso">
      <path class="kurta" fill="${C.kurta}"/>
      <path class="shade" fill="${C.kurtaD}" opacity=".55"/>
      <g class="placket">
        <path class="collar" fill="none" stroke="${C.kurtaLine}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="seam" stroke="${C.kurtaLine}" stroke-width="2" fill="none"/>
        <circle class="b1" r="1.7" fill="#b79f6d"/><circle class="b2" r="1.7" fill="#b79f6d"/><circle class="b3" r="1.7" fill="#b79f6d"/>
      </g>
    </g>
    ${armSvg('aR')}${armSvg('aL')}
    <g class="head">
      <circle cx="-16.5" cy="0" r="3.8" fill="${C.skinD}"/><circle cx="16.5" cy="0" r="3.8" fill="${C.skinD}"/>
      <ellipse cx="0" cy="0" rx="16.5" ry="19" fill="${C.skin}"/>
      <path d="M-16.8 -3 Q-19.5 -22 0 -23 Q19.5 -22 16.8 -3 Q13.5 -14 0 -14.5 Q-13.5 -14 -16.8 -3Z" fill="${C.hair}"/>
      <path d="M-16.5 -4 Q-18.5 5 -15 10 Q-14 1 -12.6 -5Z" fill="${C.hairD}"/><path d="M16.5 -4 Q18.5 5 15 10 Q14 1 12.6 -5Z" fill="${C.hairD}"/>
      <g class="face">
        <path d="M-10.5 -7.5 q4-2.6 7.6 0M3 -7.5 q4-2.6 7.6 0" fill="none" stroke="#c4c6d0" stroke-width="2.1" stroke-linecap="round"/>
        <g class="eyesOpen"><circle cx="-7" cy="-1.5" r="1.7" fill="#2b2b33"/><circle cx="7" cy="-1.5" r="1.7" fill="#2b2b33"/></g>
        <g class="eyesShut" style="display:none"><path d="M-9.6 -1.4 q2.6 2.2 5.2 0M4.4 -1.4 q2.6 2.2 5.2 0" fill="none" stroke="#2b2b33" stroke-width="1.6" stroke-linecap="round"/></g>
        <circle cx="-7" cy="-1.5" r="5.8" fill="#fff" fill-opacity=".22" stroke="#3b3f4c" stroke-width="1.6"/><circle cx="7" cy="-1.5" r="5.8" fill="#fff" fill-opacity=".22" stroke="#3b3f4c" stroke-width="1.6"/>
        <path d="M-1.4 -2 h2.8M-12.8 -3 L-16 -4.4M12.8 -3 L16 -4.4" stroke="#3b3f4c" stroke-width="1.5" stroke-linecap="round" fill="none"/>
        <path d="M0 0 q-2.6 6.4 1.2 7.4" fill="none" stroke="#c48e66" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M-8.5 9.5 Q0 4.5 8.5 9.5 Q4.5 13 0 11 Q-4.5 13 -8.5 9.5Z" fill="${C.hair}"/>
        <path d="M-5.6 14.4 Q0 19.2 5.6 14.4" fill="none" stroke="#8a4b3a" stroke-width="2" stroke-linecap="round"/>
      </g>
    </g>
  </g>
</svg>`;

  const seg = (a, b) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  const dirOf = (sgn, deg) => [sgn * Math.sin(rad(deg)), Math.cos(rad(deg))];
  const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];

  // Two-bone reach: where does the elbow go so the wrist lands on the target?
  function reach(sh, target, bias, sgn) {
    let dx = target[0] - sh[0]; let dy = target[1] - sh[1];
    let d = Math.hypot(dx, dy);
    const dmax = U + F - 0.5; const dmin = Math.abs(U - F) + 1;
    const dd = clamp(d, dmin, dmax);
    const ux = dx / (d || 1); const uy = dy / (d || 1);
    const wx = sh[0] + ux * dd; const wy = sh[1] + uy * dd;
    const ang = Math.acos(clamp((U * U + dd * dd - F * F) / (2 * U * dd), -1, 1));
    const cands = [-1, 1].map((s) => {
      const c = Math.cos(s * ang); const sn = Math.sin(s * ang);
      return [sh[0] + (ux * c - uy * sn) * U, sh[1] + (ux * sn + uy * c) * U];
    });
    cands.sort((p, q) => (bias === 'down' ? q[1] - p[1] : Math.abs(q[0] - CX) - Math.abs(p[0] - CX)));
    return { E: cands[0], W: [wx, wy] };
  }

  function create(host, opts = {}) {
    const wrap = document.createElement('div');
    wrap.innerHTML = SVG.trim();
    const svg = wrap.firstChild;
    host.append(svg);
    const q = (s) => svg.querySelector(s);
    const A = { aR: { sgn: -1 }, aL: { sgn: 1 } };
    const L = { lR: { sgn: -1 }, lL: { sgn: 1 } };
    const R = {
      upper: q('.upper'), neck: q('.neck'), torso: q('.torso'), kurta: q('.kurta'), shade: q('.shade'), placket: q('.placket'),
      collar: q('.collar'), seam: q('.seam'), b: [q('.b1'), q('.b2'), q('.b3')], head: q('.head'), face: q('.face'),
      eyesOpen: q('.eyesOpen'), eyesShut: q('.eyesShut'), chairSeat: q('.chairSeat'), chairRail: q('.chairRail'),
      cBack: q('.cBack'), cRail: q('.cRail'), cLegL: q('.cLegL'), cLegR: q('.cLegR'), cSeat: q('.cSeat'),
      rPostL: q('.rPostL'), rPostR: q('.rPostR'), rTop: q('.rTop'),
    };
    for (const k of Object.keys(A)) { const g = q(`.arm.${k}`); A[k].g = g; ['uaU', 'uaS', 'faSk', 'faU', 'faS', 'cap'].forEach((n) => { A[k][n] = g.querySelector(`.${n}`); }); A[k].hand = g.querySelector('.hand'); A[k].open = g.querySelector('.open'); A[k].fist = g.querySelector('.fist'); A[k].thumb = g.querySelector('.thumb'); A[k].thumbF = g.querySelector('.thumbF'); }
    for (const k of Object.keys(L)) { const g = q(`.leg.${k}`); L[k].g = g; ['thU', 'thS', 'shU', 'shS'].forEach((n) => { L[k][n] = g.querySelector(`.${n}`); }); L[k].foot = g.querySelector('.foot'); }

    let id = ALIAS[opts.id] || opts.id || 'arms-up'; let secs = opts.secs || 80;
    let t0 = performance.now(); let paused = false; let pausedAt = 0; let frozen = null; let raf = 0; let last = 0; let dead = false;
    const slow = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.5 : 1;

    function draw(time) {
      const st = { ...base(), ...(EX[id] ? EX[id](time, secs / 3) : {}) };
      const sit = st.sit;
      const tp0 = lerp(T, T * 0.26, sit); // how long the thigh looks (it points at us when sitting)
      const hipY = GROUND - 6 - S - tp0 - st.rise;
      const sy = hipY - 76;
      const rotC = Math.cos(rad(st.tw * 42));
      const sw = 31 * rotC;

      // chairs
      const seat = st.chair === 'seat';
      R.chairSeat.style.display = seat ? '' : 'none';
      R.chairRail.style.display = seat ? 'none' : '';
      const seatY = GROUND - 6 - S - T * 0.26 + 7; // the seat stays put even when the person stands up
      if (seat) {
        R.cBack.setAttribute('x', CX - 42); R.cBack.setAttribute('y', seatY - 80); R.cBack.setAttribute('width', 84); R.cBack.setAttribute('height', 84);
        R.cRail.setAttribute('x', CX - 48); R.cRail.setAttribute('y', seatY - 84); R.cRail.setAttribute('width', 96); R.cRail.setAttribute('height', 10);
        R.cLegL.setAttribute('x', CX - 56); R.cLegL.setAttribute('y', seatY); R.cLegL.setAttribute('height', GROUND - seatY);
        R.cLegR.setAttribute('x', CX + 48); R.cLegR.setAttribute('y', seatY); R.cLegR.setAttribute('height', GROUND - seatY);
        R.cSeat.setAttribute('x', CX - 62); R.cSeat.setAttribute('y', seatY - 2); R.cSeat.setAttribute('width', 124); R.cSeat.setAttribute('height', 13);
      }
      const railY = GROUND - 6 - S - T + 6; // hand height on the chair back when standing
      if (!seat) {
        R.rPostL.setAttribute('x', CX - 70); R.rPostL.setAttribute('y', railY); R.rPostL.setAttribute('height', GROUND - railY);
        R.rPostR.setAttribute('x', CX + 62); R.rPostR.setAttribute('y', railY); R.rPostR.setAttribute('height', GROUND - railY);
        R.rTop.setAttribute('x', CX - 76); R.rTop.setAttribute('y', railY - 5); R.rTop.setAttribute('width', 152);
      }

      // legs
      for (const k of ['lR', 'lL']) {
        const g = L[k]; const p = st[k]; const sgn = g.sgn;
        const hip = [CX + sgn * 15, hipY];
        const splay = 4 + 6 * sit;
        const dirLeg = dirOf(sgn, p.ab);
        let knee = add(hip, [dirLeg[0] * (1 + splay * 0.05 * sit), dirLeg[1]], tp0);
        knee[0] += sgn * splay * sit;
        knee[1] -= p.lift * (sit > 0.5 ? 26 : 34);
        const shin = S * (1 - 0.8 * p.ext);
        const ankle = add(knee, p.ab > 0 ? dirLeg : [sgn * 0.0, 1], shin);
        if (p.ab > 0) ankle[0] += 0;
        g.thU.setAttribute('d', seg(hip, knee)); g.thS.setAttribute('d', seg(hip, knee));
        g.shU.setAttribute('d', seg(knee, ankle)); g.shS.setAttribute('d', seg(knee, ankle));
        const fs = 1 + 0.5 * p.ext + 0.1 * p.lift; const toe = Math.min(1, st.rise / 13);
        const aim = sgn * 7 + p.rot + sgn * p.ab * 0.6;
        g.foot.setAttribute('transform', `translate(${(ankle[0] + p.ox).toFixed(1)} ${(ankle[1] + 1 + p.oy + 4 * toe).toFixed(1)}) rotate(${aim.toFixed(1)}) scale(${fs.toFixed(2)} ${(fs * (1 - 0.38 * toe)).toFixed(2)})`);
      }

      // upper body
      R.upper.setAttribute('transform', `rotate(${st.lean.toFixed(1)} ${CX} ${hipY.toFixed(1)})`);
      const sh = { aR: [CX - sw + st.shr[0] * -1, sy + 7 + st.shr[1]], aL: [CX + sw + st.shr[0], sy + 7 + st.shr[1]] };
      const br = 1 + 0.05 * st.breath;
      R.torso.setAttribute('transform', `translate(${CX} ${hipY}) scale(${(rotC * br).toFixed(3)} 1) translate(${-CX} ${-hipY})`);
      const top = sy + 2 + st.shr[1] * 0.6;
      R.kurta.setAttribute('d', `M${CX - 36} ${top + 6} Q${CX} ${top - 9} ${CX + 36} ${top + 6} L${CX + 38} ${top + 44} Q${CX + 40} ${hipY - 8} ${CX + 35} ${hipY + 16} L${CX - 35} ${hipY + 16} Q${CX - 40} ${hipY - 8} ${CX - 38} ${top + 44} Z`);
      R.shade.setAttribute('d', `M${CX - 38} ${top + 44} Q${CX - 40} ${hipY - 8} ${CX - 35} ${hipY + 16} L${CX - 28} ${hipY + 16} Q${CX - 33} ${hipY - 8} ${CX - 31} ${top + 44} Z`);
      const px = CX + st.tw * 16;
      R.placket.setAttribute('transform', `translate(${(px - CX).toFixed(1)} 0)`);
      R.collar.setAttribute('d', `M${CX - 8} ${top - 1} L${CX} ${top + 13} L${CX + 8} ${top - 1}`);
      R.seam.setAttribute('d', `M${CX} ${top + 13} V${hipY - 10}`);
      [0.22, 0.45, 0.68].forEach((f, i) => { R.b[i].setAttribute('cx', CX); R.b[i].setAttribute('cy', (top + 13 + (hipY - 10 - top - 13) * f).toFixed(1)); });
      R.neck.setAttribute('x', CX - 6.5); R.neck.setAttribute('y', sy - 22 + st.shr[1] * 0.4);

      // head
      const hc = sy - 36 + st.shr[1] * 0.4;
      R.head.setAttribute('transform', `translate(${CX} ${hc.toFixed(1)}) rotate(${st.tilt.toFixed(1)} 0 22)`);
      R.face.setAttribute('transform', `translate(${(st.yaw * 6.8).toFixed(1)} 0) scale(${(1 - 0.14 * Math.abs(st.yaw)).toFixed(3)} 1)`);
      R.eyesOpen.style.display = st.eyes > 0.5 ? 'none' : '';
      R.eyesShut.style.display = st.eyes > 0.5 ? '' : 'none';

      // arms
      for (const k of ['aR', 'aL']) {
        const g = A[k]; const spec = st[k]; const sgn = g.sgn; const S0 = sh[k];
        let E; let W; let handDeg; let hs = 1; let fist = 0; let hr = 0;
        if (spec.ik) {
          const tx = CX + sgn * spec.ik.x; const ty = spec.ik.rail ? railY - 8 : hipY + spec.ik.y;
          ({ E, W } = reach(S0, [tx, ty], 'out', sgn));
        } else if (spec.fwd) { // arm stretched towards the viewer: short forearm, big hand in front of the chest
          E = [S0[0] + sgn * 15, S0[1] + 22]; W = [S0[0] + sgn * 9, S0[1] + 40]; hs = 1.5; fist = spec.fist || 0; hr = spec.hr || 0;
        } else if (spec.cross) {
          const tx = CX - sgn * (18 - st.tw * 4); const ty = sy + 22;
          ({ E, W } = reach(S0, [tx, ty], 'down', sgn));
        } else {
          const f = spec.f || 0; const kk = 1 - 0.68 * f;
          E = add(S0, dirOf(sgn, spec.a), U * kk);
          W = add(E, dirOf(sgn, spec.a + spec.b), F * kk);
          if (f) { E[1] += 9 * f; W[1] += 15 * f; hs = 1 + 0.42 * f; }
          fist = spec.fist || 0; hr = spec.hr || 0;
        }
        const fd = [W[0] - E[0], W[1] - E[1]];
        handDeg = (Math.atan2(-fd[0], fd[1]) * 180) / Math.PI + hr;
        const m = add(E, [fd[0], fd[1]], 0.64); // where the sleeve ends and the wrist begins
        g.uaU.setAttribute('d', seg(S0, E)); g.uaS.setAttribute('d', seg(S0, E));
        g.faU.setAttribute('d', seg(E, m)); g.faS.setAttribute('d', seg(E, m));
        g.faSk.setAttribute('d', seg(m, W));
        g.cap.setAttribute('cx', S0[0]); g.cap.setAttribute('cy', S0[1]);
        g.hand.setAttribute('transform', `translate(${W[0].toFixed(1)} ${W[1].toFixed(1)}) rotate(${handDeg.toFixed(1)}) scale(${(hs * 1.22).toFixed(2)})`);
        g.open.style.display = fist > 0.5 ? 'none' : '';
        g.fist.style.display = fist > 0.5 ? '' : 'none';
        g.thumb.setAttribute('transform', `translate(${(-sgn * 6.6).toFixed(1)} 0) rotate(${(sgn * 32).toFixed(0)})`);
      }
    }

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return; // about 30 pictures a second is plenty
      last = now;
      if (frozen !== null) return;
      draw(((paused ? pausedAt : now) - t0) / 1000 * slow);
    }
    draw(0);
    raf = requestAnimationFrame(frame);
    return {
      svg,
      set(next, s2) { id = ALIAS[next] || next; secs = s2 || 80; frozen = null; t0 = performance.now(); pausedAt = t0; draw(0); },
      pause(p) { if (p === paused) return; if (p) pausedAt = performance.now(); else t0 += performance.now() - pausedAt; paused = p; },
      at(next, time, s2) { id = ALIAS[next] || next; secs = s2 || 80; frozen = time; draw(time); }, // for checking a single moment
      destroy() { dead = true; cancelAnimationFrame(raf); svg.remove(); },
    };
  }
  return { create, ids: Object.keys(EX) };
})();
const createFigure = FIGURE.create;
