// The launch-field steps. Each step draws its own controls into the card and calls done() when finished.
import { SCHEMES, drawSwatch } from './balloon.js';
import { windAngle, windWords } from './hud.js';
import { clamp } from './land.js';
import { levelTemp, FT } from './sim.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export function holdable(b, on, off = () => {}) {
  const dn = e => { if (b.disabled) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('held'); on(); }, up = () => { if (b.classList.contains('held')) { b.classList.remove('held'); off(); } };
  b.addEventListener('pointerdown', dn); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !b.disabled) { e.preventDefault(); b.classList.add('held'); on(); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } }); b.addEventListener('blur', up);
}
const button = (box, cls, text, fn) => { const b = el('button', cls, text); if (fn) b.addEventListener('click', fn); box.append(b); return b; };
function checklist(box, items, onAll, onEach = () => {}) {
  const w = el('div', 'checks'); box.append(w); let n = 0;
  items.forEach((t, i) => { const b = button(w, '', t, () => { if (b.classList.contains('on')) return; b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); onEach(i); if (++n === items.length) onAll(); }); });
}
// smooth change over time
export const makeTweens = () => { const list = []; return { clear() { list.length = 0; }, add(o, k, to, sec, then) { list.push({ o, k, from: o[k], to, sec, t: 0, then }); }, tick(dt) { for (const w of [...list]) { w.t += dt; const a = clamp(w.t / w.sec, 0, 1); if (!list.includes(w)) continue; w.o[w.k] = w.from + (w.to - w.from) * a * a * (3 - 2 * a); if (a === 1) { list.splice(list.indexOf(w), 1); w.then?.(); } } } }; };

export const STEPS = [
  {
    title: 'Check the wind', cam: 'wide',
    text: "You can't steer a balloon, only pick a height where the wind goes your way. So first, send up a little helium balloon and watch where it drifts.",
    build(g, box, done) {
      const w = el('div', 'winds'); box.append(w);
      const rows = g.layers.slice().reverse().map(l => { const d = el('div'), i = g.layers.indexOf(l), lo = i ? Math.round(g.layers[i - 1].top * FT / 50) * 50 : 0; d.append(el('b', '', `${lo}–${Math.round(l.top * FT / 50) * 50} ft`)); d.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" style="transform:rotate(${windAngle(l) * 57.3}deg)"><path d="M12 2l7 9h-5v11h-4V11H5z" fill="#d63a22"/></svg>`); d.append(el('span', '', windWords(l))); w.append(d); return { d, l }; });
      const b = button(box, 'act', 'Release the test balloon', () => { b.disabled = true; b.textContent = 'Watching it climb…'; g.releasePibal(); });
      return { tick() { if (!g.pibal.on) return; for (const r of rows) if (g.pibal.h > r.l.mid) r.d.classList.add('on'); if (g.pibal.h > g.layers[3].mid + 30 && !this.ok) { this.ok = true; b.remove(); box.append(el('p', 'note', 'Each height has its own wind. Low takes you left, high takes you right. Remember that when you pick a field.')); done(); } } };
    },
  },
  {
    title: 'Load the propane', cam: 'basket',
    text: 'Two tanks, enough for well over an hour. Fill each to about 80%, inside the green band. Propane swells as it warms, so it needs room at the top.',
    build(g, box, done) {
      const w = el('div', 'tanks'); box.append(w); const held = [false, false], ready = [false, false];
      const parts = [0, 1].map(i => {
        const t = el('div', 'tank'), can = el('div', 'can'), z = el('u'), l = el('i'); can.append(l, z); const lab = el('span', '', `Tank ${i + 1}: empty`); t.append(can, lab); const b = el('button', 'act', 'Hold to fill'); t.append(b); w.append(t);
        holdable(b, () => { held[i] = true; g.audio.start(); }, () => { held[i] = false; if (g.fill[i] >= .73 && !ready[i]) { ready[i] = true; b.disabled = true; b.textContent = 'In the basket'; g.bal.tanks[i].visible = true; g.audio.clip(); if (ready[0] && ready[1]) done(); } }); return { l, lab, b };
      });
      return { tick(dt) { let any = 0; [0, 1].forEach(i => { if (held[i] && !ready[i]) { any = .5; g.fill[i] = Math.min(.9, g.fill[i] + dt * .26); } else if (g.fill[i] > .8) g.fill[i] = Math.max(.8, g.fill[i] - dt * .1); parts[i].l.style.height = g.fill[i] * 100 + '%'; parts[i].lab.textContent = g.fill[i] > .84 ? 'A bit over, letting some out' : g.fill[i] > .73 ? 'Just right' : `Tank ${i + 1}: ${Math.round(g.fill[i] * 100)}%`; }); g.hiss = any; }, end() { g.hiss = 0; } };
    },
  },
  {
    title: 'Test the burner', cam: 'burner',
    text: 'Connect the hoses, light the pilot flame, then give it a blast. You want a clean, loud flame before you trust it with your morning.',
    build(g, box, done) {
      let sec = 0, on = false; const m = el('div', 'meter'), i = el('i'); m.append(i);
      checklist(box, ['Connect both hoses, sniff for leaks', 'Light the pilot flame'], () => { f.disabled = false; g.audio.puffLit?.(); }, n => { if (n === 0) g.bal.hoses.visible = true; g.audio.clip(); });
      const f = button(box, 'act fire', 'Hold to blast'); f.disabled = true; box.append(m); let fin = false;
      holdable(f, () => { on = true; }, () => { on = false; });
      return { tick(dt) { g.fire = on; if (on) sec += dt; i.style.width = Math.min(100, sec / 2 * 100) + '%'; if (sec > 2 && !on && !fin) { fin = true; f.disabled = true; f.textContent = 'Burner is good'; done(); } }, end() { g.fire = false; } };
    },
  },
  {
    title: 'Roll out the balloon', cam: 'long',
    text: 'The fabric part is called the envelope. Tip the basket on its side, roll the envelope out downwind, and clip its cables to the basket. Which one are we flying?',
    build(g, box, done) {
      const p = el('div', 'picks'); box.append(p);
      SCHEMES.forEach(s => { const b = el('button', s.id === g.scheme.id ? 'on' : ''), c = el('canvas'); c.width = 116; c.height = 144; b.append(c, s.name); drawSwatch(c, s); b.onclick = () => { g.setScheme(s); [...p.children].forEach(x => x.classList.toggle('on', x === b)); }; p.append(b); });
      const st = g.bal.st, b = button(box, 'act', 'Tip the basket and roll it out', () => {
        b.disabled = true; b.textContent = 'Rolling out…';
        g.tw.add(st, 'tip', 1, 1.6, () => { g.audio.thud(.5); g.tw.add(st, 'out', 1, 4, () => { b.remove(); let n = 0; const k = button(box, 'act', 'Clip a cable (0 of 4)', () => { g.audio.clip(); k.textContent = `Clip a cable (${++n} of 4)`; if (n === 4) { k.disabled = true; k.textContent = 'All four cables clipped'; done(); } }); }); });
      });
    },
  },
  {
    title: 'Blow it up with cold air', cam: 'long',
    text: 'A big fan fills the envelope while it lies on the ground. No heat yet. With it half full, the pilot walks right inside to check the vent at the top.',
    build(g, box, done) {
      const st = g.bal.st, b = button(box, 'act', 'Start the fan', () => {
        b.disabled = true; b.textContent = 'Filling…'; g.bal.st.spin = 1;
        g.tw.add(st, 'fill', .72, 10, () => { b.disabled = false; b.textContent = 'Step inside and check the vent'; b.onclick = () => { b.disabled = true; b.textContent = 'Looking around…'; g.setCam('inside'); g.tw.add({ a: 0 }, 'a', 1, 6.5, () => { if (!b.isConnected) return; g.setCam('long'); b.textContent = 'Vent is sealed, no holes'; done(); }); }; });
      });
    },
  },
  {
    title: 'Now add heat', cam: 'stand',
    text: 'Aim the burner into the mouth and hold it. Hot air is lighter than cold air, so the envelope lifts itself and pulls the basket upright.',
    build(g, box, done) {
      const m = el('div', 'meter'), i = el('i'), f = el('button', 'act fire', 'Hold to burn'); m.append(i); box.append(f, m); let on = false, k = 0, fin = false; const st = g.bal.st;
      holdable(f, () => on = true, () => on = false);
      return { tick(dt) { g.fire = on && !fin; if (!fin) { k = clamp(k + (on ? dt / 8 : -dt / 60), 0, 1); st.fill = .72 + .28 * clamp(k / .6, 0, 1); st.up = clamp((k - .22) / .78, 0, 1); st.tip = 1 - clamp((k - .62) / .36, 0, 1); st.spin = Math.max(0, 1 - k * 3); i.style.width = k * 100 + '%'; if (k >= 1) { fin = true; f.disabled = true; f.textContent = 'She is standing'; done(); } } }, end() { g.fire = false; } };
    },
  },
  {
    title: 'Hang the sandbags', cam: 'basket',
    text: "She's light now and wants to go. Sandbags hold the basket down while people climb in. Hot air balloons don't drop sand to climb, that's gas balloons. You have a burner for that.",
    build(g, box, done) { let n = 0; const b = button(box, 'act', 'Hang a sandbag (0 of 6)', () => { if (n > 5) return; g.bal.bags[n].visible = true; g.audio.bag(); b.textContent = `Hang a sandbag (${++n} of 6)`; if (n === 6) { b.disabled = true; b.textContent = 'She stays put'; done(); } }); },
  },
  {
    title: 'Everyone aboard', cam: 'basket',
    text: 'Three last things before you go.',
    build(g, box, done) { checklist(box, ['Passengers in, and they practice landing: knees bent, hold the handles', 'Pull the red vent line, and watch it close again', 'Set the altimeter, radio check with the chase truck'], done, i => { if (i === 0) { g.bal.people.forEach(p => p.visible = true); g.audio.thud(.3); } else if (i === 1) g.audio.clip(); else { g.audio.radio(); g.toast('Chase truck', 'Loud and clear. We will follow you along the road.'); } }); },
  },
  {
    title: 'Lift off', cam: 'launch', last: true,
    text: 'Unhook the sandbags, then burn until the needle is in the green. The basket will go light on its feet. Then let go of the rope.',
    build(g, box) {
      const b = button(box, 'act', 'Unhook the sandbags', () => { b.disabled = true; g.bal.bags.forEach((s, i) => setTimeout(() => { s.visible = false; g.audio.bag(); }, i * 160)); b.textContent = 'Sandbags are off'; f.disabled = false; bagsOff = true; });
      let bagsOff = false, on = false; const m = el('div', 'meter'), i = el('i'), z = el('u'); m.append(i, z); const f = el('button', 'act fire', 'Hold to burn'); f.disabled = true; box.append(f, m); const r = button(box, 'big', 'Let go of the rope', () => g.launch()); r.disabled = true;
      holdable(f, () => on = true, () => on = false); const lv = levelTemp(g.sim.y); g.sim.T = 160; const pc = t => (t - 140) / 65 * 100; z.style.left = pc(lv + 3) + '%'; z.style.width = pc(lv + 14) - pc(lv + 3) + '%';
      return { tick(dt) { g.fire = on && g.sim.T < lv + 13; if (g.fire) g.sim.T += dt * 6; else g.sim.T = Math.max(156, g.sim.T - dt * .35); i.style.width = pc(g.sim.T) + '%'; r.disabled = !(bagsOff && g.sim.T > lv + 3); g.light = clamp((g.sim.T - lv + 6) / 12, 0, 1); }, end() { g.fire = false; } };
    },
  },
];
